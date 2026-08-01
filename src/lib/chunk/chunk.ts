import type {
  MarkdownBlock,
  MarkdownDocument,
  MarkdownListBlock,
  MarkdownSection,
  MarkdownTableBlock,
} from '../process-markdown';
import { textModel } from '../textModel';

export interface Chunk {
  id: string;
  documentId: string;
  title: string;
  headings: string[];
  content: string;
  blockTypes: string[];
  tokenCount: number;
  metadata: {
    source: string;
  };
}

interface DocumentContext {
  documentId: string;
  title: string;
  source: string;
}

// Token budget per chunk, counted via textModel's real tokenizer.
// Kept comfortably under embedding models' typical ~512-token limits.
const MAX_CHUNK_TOKENS = 512;

/**
 * Chunker splits a MarkdownDocument (as produced by MarkdownProcessor) into
 * retrieval-sized chunks.
 *
 * Step 1: one section = one chunk, by default.
 * Step 2: if a section's blocks exceed {@link MAX_CHUNK_TOKENS}, it's split
 * into multiple chunks by greedily packing consecutive blocks — a
 * paragraph is always kept intact and never split across chunks, so a
 * chunk may end up over budget if a single paragraph is that big on its
 * own. `list` and `table` blocks are the exception: their items/rows are
 * independent units (e.g. citations in a References list, or unrelated
 * rows in a comparison table), so an oversized list/table is split at
 * item/row boundaries into several smaller blocks before packing.
 */
class Chunker {
  private nextChunkId = 0;

  /**
   * Chunks a parsed Markdown document.
   * @param document The document to chunk.
   * @param documentId Identifier for the source document, e.g. so chunks
   * from different documents in the same collection can be told apart.
   * @param source Where the document came from, e.g. its original filename
   * — stored on each chunk's `metadata.source`.
   * @returns The document's chunks, in reading order. A heading with no
   * blocks of its own still produces a heading-only chunk.
   */
  public async chunk(
    document: MarkdownDocument,
    documentId: string,
    source: string,
  ): Promise<Chunk[]> {
    if (typeof documentId !== 'string' || !documentId.trim()) {
      throw new Error('documentId must be a non-empty string.');
    }
    if (typeof source !== 'string' || !source.trim()) {
      throw new Error('source must be a non-empty string.');
    }

    this.nextChunkId = 0;
    const context: DocumentContext = {
      documentId,
      title: document.title,
      source,
    };
    const chunks: Chunk[] = [];

    await this.addChunksForBlocks(
      context,
      [document.title],
      document.blocks,
      chunks,
    );

    for (const section of document.children) {
      await this.collectChunks(context, section, [], chunks);
    }

    return chunks;
  }

  private async collectChunks(
    context: DocumentContext,
    section: MarkdownSection,
    parentHeadings: string[],
    chunks: Chunk[],
  ): Promise<void> {
    const headings = [...parentHeadings, section.heading];
    await this.addChunksForBlocks(context, headings, section.blocks, chunks);

    for (const child of section.children) {
      await this.collectChunks(context, child, headings, chunks);
    }
  }

  /**
   * Greedily packs a section's blocks into one or more chunks: blocks
   * accumulate into the current chunk until the next block would push it
   * over {@link MAX_CHUNK_TOKENS}, at which point the current chunk is
   * flushed and a new one starts with that block.
   */
  private async addChunksForBlocks(
    context: DocumentContext,
    headings: string[],
    blocks: MarkdownBlock[],
    chunks: Chunk[],
  ): Promise<void> {
    if (blocks.length === 0) {
      if (headings.length > 0) {
        await this.pushChunk(context, headings, [], chunks);
      }
      return;
    }

    const expandedBlocks = await this.splitOversizedBlocks(blocks);

    let group: MarkdownBlock[] = [];
    let groupTokens = 0;

    for (const block of expandedBlocks) {
      const blockTokens = await this.countTokens(this.blockToText(block));

      if (group.length > 0 && groupTokens + blockTokens > MAX_CHUNK_TOKENS) {
        await this.pushChunk(context, headings, group, chunks);
        group = [];
        groupTokens = 0;
      }

      group.push(block);
      groupTokens += blockTokens;
    }

    if (group.length > 0) {
      await this.pushChunk(context, headings, group, chunks);
    }
  }

  private async pushChunk(
    context: DocumentContext,
    headings: string[],
    blocks: MarkdownBlock[],
    chunks: Chunk[],
  ): Promise<void> {
    const blockText = blocks
      .map((block) => this.blockToText(block))
      .join('\n\n');
    // Prepend the heading path so the embedded text carries its section
    // context (e.g. "IV. COMPARISON...\n\nA. IoT application layer
    // protocols\n\nCoAP is lightweight...") instead of isolated body text.
    const content = [...headings, blockText].filter(Boolean).join('\n\n');

    chunks.push({
      id: `chunk-${this.nextChunkId++}`,
      documentId: context.documentId,
      title: context.title,
      headings,
      content,
      blockTypes: blocks.map((block) => block.type),
      tokenCount: await this.countTokens(content),
      metadata: { source: context.source },
    });
  }

  /**
   * Replaces any `list` or `table` block that alone exceeds
   * {@link MAX_CHUNK_TOKENS} with several smaller blocks of the same type,
   * split at item/row boundaries. Other block types (paragraphs) pass
   * through unchanged — only a list's items or a table's rows are
   * independent enough to split without losing meaning.
   */
  private async splitOversizedBlocks(
    blocks: MarkdownBlock[],
  ): Promise<MarkdownBlock[]> {
    const expanded: MarkdownBlock[] = [];

    for (const block of blocks) {
      if (block.type !== 'list' && block.type !== 'table') {
        expanded.push(block);
        continue;
      }

      const tokens = await this.countTokens(this.blockToText(block));
      if (tokens <= MAX_CHUNK_TOKENS) {
        expanded.push(block);
        continue;
      }

      if (block.type === 'list') {
        expanded.push(...(await this.splitListByItems(block)));
      } else {
        expanded.push(...(await this.splitTableByRows(block)));
      }
    }

    return expanded;
  }

  /**
   * Greedily packs a single oversized list's items into multiple smaller
   * list blocks, each kept under {@link MAX_CHUNK_TOKENS} — the same
   * greedy-packing approach {@link addChunksForBlocks} uses for whole
   * blocks, just applied one level down, at item granularity.
   */
  private async splitListByItems(
    block: MarkdownListBlock,
  ): Promise<MarkdownListBlock[]> {
    const lists: MarkdownListBlock[] = [];
    let items: string[] = [];
    let itemsTokens = 0;

    for (const item of block.items) {
      const itemTokens = await this.countTokens(`- ${item}`);

      if (items.length > 0 && itemsTokens + itemTokens > MAX_CHUNK_TOKENS) {
        lists.push({ type: 'list', ordered: block.ordered, items });
        items = [];
        itemsTokens = 0;
      }

      items.push(item);
      itemsTokens += itemTokens;
    }

    if (items.length > 0) {
      lists.push({ type: 'list', ordered: block.ordered, items });
    }

    return lists;
  }

  /**
   * Greedily packs a single oversized table's rows into multiple smaller
   * tables, each kept under {@link MAX_CHUNK_TOKENS} — the same
   * greedy-packing approach {@link splitListByItems} uses for list items,
   * just applied to table rows instead (e.g. a 20-row comparison table
   * becomes several ~200–300 token chunks instead of one huge one).
   */
  private async splitTableByRows(
    block: MarkdownTableBlock,
  ): Promise<MarkdownTableBlock[]> {
    const tables: MarkdownTableBlock[] = [];
    let rows: Record<string, string>[] = [];
    let rowsTokens = 0;

    for (const row of block.rows) {
      const rowTokens = await this.countTokens(this.tableToText([row]));

      if (rows.length > 0 && rowsTokens + rowTokens > MAX_CHUNK_TOKENS) {
        tables.push({ type: 'table', rows });
        rows = [];
        rowsTokens = 0;
      }

      rows.push(row);
      rowsTokens += rowTokens;
    }

    if (rows.length > 0) {
      tables.push({ type: 'table', rows });
    }

    return tables;
  }

  private blockToText(block: MarkdownBlock): string {
    switch (block.type) {
      case 'paragraph':
        return block.text;
      case 'list':
        return block.items.map((item) => `- ${item}`).join('\n');
      case 'table':
        return this.tableToText(block.rows);
    }
  }

  /**
   * Renders table rows as readable "key: value" text instead of raw JSON
   * (e.g. `{"Parameter":"Architecture","CoAP":"Request/Response"}`), which
   * embeds and reads far better for retrieval and for an LLM prompt.
   */
  private tableToText(rows: Record<string, string>[]): string {
    return rows
      .map((row) =>
        Object.entries(row)
          .map(([key, value]) => `${key}: ${value}`)
          .join('\n'),
      )
      .join('\n\n');
  }

  /**
   * Counts tokens via textModel's real tokenizer, short-circuiting to 0 for
   * empty/whitespace-only text (which the tokenizer would otherwise reject).
   */
  private async countTokens(text: string): Promise<number> {
    if (!text.trim()) {
      return 0;
    }
    return textModel.countTokens(text);
  }
}

export const chunker = new Chunker();
