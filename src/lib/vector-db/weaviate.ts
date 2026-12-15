import weaviate, { WeaviateClient } from 'weaviate-client';
import { Chunk } from '../chunk';
import { textModel } from '../textModel';

const WEAVIATE_HOST = process.env.WEAVIATE_HOST ?? 'localhost';
const WEAVIATE_PORT = Number(process.env.WEAVIATE_PORT ?? 8080);
const COLLECTION_NAME =
  process.env.WEAVIATE_COLLECTION_NAME ?? 'RagResearchPaper';
const WEAVIATE_MODE = (process.env.WEAVIATE_MODE ?? '').toLowerCase();
const WEAVIATE_CLOUD_URL = process.env.WEAVIATE_CLOUD_URL ?? '';
const WEAVIATE_CLOUD_API_KEY = process.env.WEAVIATE_CLOUD_API_KEY ?? '';

// Mirrors the Chunk interface (chunk.ts). Chunk.id is stored as `chunkId`
// rather than `id` — Weaviate reserves the `id` property name for the
// object's own UUID, so a schema property literally named `id` would
// collide with that. chunkId isn't globally unique on its own (it resets
// per chunk() call), but combined with documentId it's useful for tracing
// a returned object back to its position within its source document.
const CHUNK_PROPERTIES = [
  { name: 'chunkId', dataType: weaviate.configure.dataType.TEXT },
  { name: 'documentId', dataType: weaviate.configure.dataType.TEXT },
  { name: 'title', dataType: weaviate.configure.dataType.TEXT },
  { name: 'headings', dataType: weaviate.configure.dataType.TEXT_ARRAY },
  { name: 'content', dataType: weaviate.configure.dataType.TEXT },
  { name: 'blockTypes', dataType: weaviate.configure.dataType.TEXT_ARRAY },
  { name: 'tokenCount', dataType: weaviate.configure.dataType.INT },
  {
    name: 'metadata',
    dataType: weaviate.configure.dataType.OBJECT,
    nestedProperties: [
      { name: 'source', dataType: weaviate.configure.dataType.TEXT },
    ],
  },
];

export interface StoredChunk {
  id: string;
  chunk: Omit<Chunk, 'id'> & { chunkId: string };
}

export interface StoredDocument {
  documentId: string;
  source: string;
  title: string;
  chunkCount: number;
}

enum EWeaviateMode {
  Cloud = 'cloud',
  Local = 'local',
}
type TWeaviateMode = EWeaviateMode.Cloud | EWeaviateMode.Local;

/**
 * VectorDb wraps a Weaviate client connection for storing and searching
 * document chunk embeddings, all within a single collection named
 * {@link COLLECTION_NAME} (override via the `WEAVIATE_COLLECTION_NAME` env
 * var).
 */
class VectorDb {
  private clientPromise: Promise<WeaviateClient> | null = null;

  /**
   * Opens a connection to the local Dockerized Weaviate instance.
   * @returns A promise resolving to the local Weaviate client.
   */
  private connectToLocalWeaviate(): Promise<WeaviateClient> {
    return weaviate.connectToLocal({
      host: WEAVIATE_HOST,
      port: WEAVIATE_PORT,
    });
  }

  /**
   * Opens a connection to the Weaviate Cloud cluster using the configured API key.
   * @returns A promise resolving to the cloud Weaviate client.
   */
  private connectToCloudWeaviate(): Promise<WeaviateClient> {
    if (!WEAVIATE_CLOUD_URL || !WEAVIATE_CLOUD_API_KEY) {
      throw new Error(
        'WEAVIATE_CLOUD_URL and WEAVIATE_CLOUD_API_KEY must be set when WEAVIATE_MODE=cloud.',
      );
    }

    return weaviate.connectToWeaviateCloud(WEAVIATE_CLOUD_URL, {
      authCredentials: new weaviate.ApiKey(WEAVIATE_CLOUD_API_KEY),
    });
  }

  /**
   * Lazily initializes and returns the shared Weaviate client connection.
   * @returns A promise resolving to the connected client.
   */
  private getClient(): Promise<WeaviateClient> {
    if (
      !WEAVIATE_MODE ||
      (WEAVIATE_MODE !== EWeaviateMode.Cloud &&
        WEAVIATE_MODE !== EWeaviateMode.Local)
    ) {
      throw new Error(
        'WEAVIATE_MODE environment variable is not set. Must be "cloud" or "local".',
      );
    }

    if (!this.clientPromise) {
      const mapToWeaviateConnectionMethod = (
        WEAVIATE_CONNECTION_MODE: TWeaviateMode,
      ): Promise<WeaviateClient> => {
        const connectionMethods: Record<string, () => Promise<WeaviateClient>> =
          {
            [EWeaviateMode.Cloud]: () => this.connectToCloudWeaviate(),
            [EWeaviateMode.Local]: () => this.connectToLocalWeaviate(),
          };

        return connectionMethods[WEAVIATE_CONNECTION_MODE]().catch((err) => {
          // Allow a future call to retry instead of caching the failure forever.
          this.clientPromise = null;
          throw err;
        });
      };

      this.clientPromise = mapToWeaviateConnectionMethod(
        WEAVIATE_MODE as TWeaviateMode,
      );
    }

    return this.clientPromise;
  }

  /**
   * Eagerly starts the Weaviate connection and ensures
   * {@link COLLECTION_NAME} exists, instead of waiting for the first real
   * operation — so real requests don't pay the connection/setup cost, and
   * later calls like `insertChunks` don't need to check for the
   * collection's existence themselves.
   */
  public async warmup(): Promise<void> {
    console.log('Weaviate: Connecting...');
    await this.getClient();
    console.log('Weaviate: Connected.');
    console.log(`Weaviate: Ensuring collection "${COLLECTION_NAME}" exists...`);
    await this.createCollection();
    console.log('Weaviate: Collection ready.');
  }

  /**
   * Creates {@link COLLECTION_NAME}, shaped to store {@link Chunk}s, with
   * no vectorizer configured (embeddings are supplied by the caller via
   * `textModel.embed`, not computed by Weaviate itself). A no-op if the
   * collection already exists.
   */
  private async createCollection(): Promise<void> {
    const client = await this.getClient();
    if (await client.collections.exists(COLLECTION_NAME)) {
      return;
    }

    await client.collections.create({
      name: COLLECTION_NAME,
      properties: CHUNK_PROPERTIES,
      vectorizers: weaviate.configure.vectorizer.none(),
    });
  }

  /**
   * Deletes {@link COLLECTION_NAME} and everything stored in it. A no-op
   * if the collection doesn't exist.
   */
  public async deleteCollection(): Promise<void> {
    const client = await this.getClient();
    if (!(await client.collections.exists(COLLECTION_NAME))) {
      return;
    }

    await client.collections.delete(COLLECTION_NAME);
  }

  /**
   * Checks whether any chunks for the given document are already stored —
   * a guard against re-ingesting the same document and ending up with
   * duplicate chunks. Matches purely on `documentId`; a different document
   * that happens to reuse the same `documentId` (e.g. from a copy-paste
   * mistake) would be treated as already-inserted.
   * @param documentId The document identifier to look for.
   * @returns Whether at least one chunk with that `documentId` exists.
   */
  public async documentExists(documentId: string): Promise<boolean> {
    if (typeof documentId !== 'string' || !documentId.trim()) {
      throw new Error('documentId must be a non-empty string.');
    }

    const client = await this.getClient();
    const collection = client.collections.get(COLLECTION_NAME);

    const result = await collection.query.fetchObjects({
      filters: collection.filter.byProperty('documentId').equal(documentId),
      limit: 1,
    });

    return result.objects.length > 0;
  }

  /**
   * Inserts chunks, embedding each one's title + content via
   * `textModel.embed` first (the collection has no vectorizer of its own —
   * see {@link createCollection}). Sends all chunks in a single batch
   * request; check the thrown error's message for how many failed if any
   * did.
   * @param chunks The chunks to insert.
   * @throws An error if any chunk fails to insert.
   */
  public async insertChunks(chunks: Chunk[]): Promise<void> {
    if (!Array.isArray(chunks) || chunks.length === 0) {
      throw new Error('chunks must be a non-empty array.');
    }

    const client = await this.getClient();
    const collection = client.collections.get(COLLECTION_NAME);

    const objects = await Promise.all(
      chunks.map(async (chunk) => {
        // chunk.content already includes its heading hierarchy (see pushChunk in
        // chunk.ts). Prefix only the document title before embedding.
        const embeddingText = [chunk.title, chunk.content].join('\n\n');

        return {
          properties: {
            chunkId: chunk.id,
            documentId: chunk.documentId,
            title: chunk.title,
            headings: chunk.headings,
            content: chunk.content,
            blockTypes: chunk.blockTypes,
            tokenCount: chunk.tokenCount,
            metadata: chunk.metadata,
          },
          vectors: await textModel.embed(embeddingText),
        };
      }),
    );

    const result = await collection.data.insertMany(objects);
    if (result.hasErrors) {
      const failureCount = Object.keys(result.errors).length;
      const [firstError] = Object.values(result.errors);
      throw new Error(
        `Failed to insert ${failureCount} of ${chunks.length} chunks: ${firstError?.message}`,
      );
    }
  }

  /**
   * Finds the chunks most similar to a query, via a near-vector search
   * against `queryText`'s own embedding.
   * @param queryText The text to search for.
   * @param limit How many chunks to return, at most.
   * @returns The matching chunks, most similar first. `id` is the
   * Weaviate object's own UUID — the actual stable identifier for this
   * stored object; `chunk.chunkId` is the (not globally unique) id
   * generated at chunking time (see the note on {@link CHUNK_PROPERTIES}).
   * `distance` is lower for more similar matches, `undefined` if Weaviate
   * didn't return it.
   */
  public async search(
    queryText: string,
    limit = 5,
    documentId?: string,
  ): Promise<(StoredChunk & { distance: number | undefined })[]> {
    if (typeof queryText !== 'string' || !queryText.trim()) {
      throw new Error('queryText must be a non-empty string.');
    }
    if (
      documentId !== undefined &&
      (typeof documentId !== 'string' || !documentId.trim())
    ) {
      throw new Error('documentId must be a non-empty string when provided.');
    }

    const client = await this.getClient();
    const collection = client.collections.get(COLLECTION_NAME);
    const vector = await textModel.embed(queryText);

    const result = await collection.query.nearVector(vector, {
      limit,
      returnMetadata: ['distance'],
      ...(documentId
        ? {
            filters: collection.filter
              .byProperty('documentId')
              .equal(documentId),
          }
        : {}),
    });

    return result.objects.map((object) => ({
      ...this.toStoredChunk(object),
      distance: object.metadata?.distance,
    }));
  }

  /**
   * Lists indexed documents by grouping stored chunks by documentId.
   */
  public async listDocuments(): Promise<StoredDocument[]> {
    const client = await this.getClient();
    const collection = client.collections.get(COLLECTION_NAME);
    const documents = new Map<string, StoredDocument>();

    for await (const object of collection.iterator()) {
      const properties = object.properties as Record<string, unknown>;
      const documentId = properties.documentId;
      if (typeof documentId !== 'string' || !documentId) {
        continue;
      }

      const metadata = properties.metadata as { source?: unknown } | undefined;
      const source =
        typeof metadata?.source === 'string' ? metadata.source : 'Untitled PDF';
      const title =
        typeof properties.title === 'string' ? properties.title : source;
      const existing = documents.get(documentId);

      if (existing) {
        existing.chunkCount += 1;
      } else {
        documents.set(documentId, {
          documentId,
          source,
          title,
          chunkCount: 1,
        });
      }
    }

    return [...documents.values()].sort((a, b) =>
      a.source.localeCompare(b.source),
    );
  }

  /**
   * Retrieves every chunk in {@link COLLECTION_NAME}, without vectors —
   * pages through the whole collection automatically via Weaviate's
   * cursor-based iterator, rather than a single size-limited request.
   * @returns Every stored chunk, in no particular order.
   */
  public async getAllChunks(): Promise<StoredChunk[]> {
    const client = await this.getClient();
    const collection = client.collections.get(COLLECTION_NAME);

    const chunks: StoredChunk[] = [];
    for await (const object of collection.iterator()) {
      chunks.push(this.toStoredChunk(object));
    }

    return chunks;
  }

  /**
   * Maps a raw Weaviate object back into a {@link StoredChunk}, pairing
   * its own UUID with the chunk properties stored on it.
   */
  private toStoredChunk(object: {
    uuid: string;
    properties: Record<string, unknown>;
  }): StoredChunk {
    return {
      id: object.uuid,
      chunk: {
        chunkId: object.properties.chunkId as string,
        documentId: object.properties.documentId as string,
        title: object.properties.title as string,
        headings: object.properties.headings as string[],
        content: object.properties.content as string,
        blockTypes: object.properties.blockTypes as string[],
        tokenCount: object.properties.tokenCount as number,
        metadata: object.properties.metadata as { source: string },
      },
    };
  }

  /**
   * Deletes every chunk belonging to a document — e.g. to clear out stale
   * chunks before re-inserting an updated version of the same document. A
   * no-op if no chunks match.
   * @param documentId The document whose chunks should be removed.
   */
  public async deleteDocument(documentId: string): Promise<void> {
    if (typeof documentId !== 'string' || !documentId.trim()) {
      throw new Error('documentId must be a non-empty string.');
    }

    const client = await this.getClient();
    const collection = client.collections.get(COLLECTION_NAME);

    await collection.data.deleteMany(
      collection.filter.byProperty('documentId').equal(documentId),
    );
  }
}

export const vectorDb = new VectorDb();
