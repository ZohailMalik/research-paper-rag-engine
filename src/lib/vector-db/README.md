# Weaviate Vector Database

The **Weaviate** library is responsible for storing, retrieving, and managing semantic document chunks within the vector database.

It acts as the persistence layer for Retrieval-Augmented Generation (RAG), providing a simple abstraction over Weaviate operations while keeping the rest of the application independent of database-specific APIs.

---

# Why a Vector Database?

Traditional databases retrieve documents using exact keyword matching.

Research documents often require semantic search.

For example:

### Keyword Search

```text
Query

low latency communication

↓

Matches

"low latency communication"
```

Documents using different terminology such as _edge inference_, _real-time processing_, or _reduced response time_ may not be returned.

### Semantic Search

```text
Query

low latency communication

        │
        ▼

Generate Embedding

        │
        ▼

Vector Similarity Search

        │
        ▼

Retrieve Semantically Similar Chunks
```

Instead of matching words, semantic search retrieves documents based on meaning.

---

# Overview

```text
Semantic Chunk
        │
        ▼
Generate Embedding
        │
        ▼
Store in Weaviate
        │
        ▼
────────────────────
        │
        ▼
User Query
        │
        ▼
Generate Embedding
        │
        ▼
Vector Search
        │
        ▼
Relevant Chunks
```

The library provides storage and retrieval operations while hiding the underlying Weaviate client implementation.

---

# Client Initialization

The library lazily initializes a single Weaviate client instance.

```text
Application
      │
      ▼
getClient()
      │
      ▼
Existing Client?
      │
 Yes──┴──No
 │          │
 ▼          ▼
Reuse    Create Client
             │
             ▼
         Cache Instance
```

The client is created only once and reused throughout the application's lifetime.

---

# Collection Management

Before storing any data, the library verifies that the configured collection exists.

```text
Application Startup
        │
        ▼
Collection Exists?
        │
 Yes────┴────No
 │             │
 ▼             ▼
Continue   Create Collection
```

The collection is created with the schema required by the application if it does not already exist.

---

# Storing Chunks

Chunks are stored together with their embeddings.

```text
Chunk
   │
   ▼
Generate Embedding
   │
   ▼
Build Object
   │
   ▼
Insert into Collection
```

Each stored object contains the chunk content together with its associated metadata and embedding vector.

---

# Batch Import

Multiple chunks are inserted using batch operations.

```text
Chunks
   │
   ▼
Build Batch Objects
   │
   ▼
Batch Insert
   │
   ▼
Store Collection
```

Batch insertion reduces the number of requests required to populate the vector database.

---

# Semantic Search

A search request follows the workflow below.

```text
User Query
      │
      ▼
Generate Embedding
      │
      ▼
Near Vector Search
      │
      ▼
Rank Results
      │
      ▼
Return Matching Chunks
```

The query embedding is compared against stored vectors using vector similarity.

Only the top matching chunks are returned.

---

# Search Results

Each search result includes both the stored chunk and its similarity score.

```text
Search Result

├── Chunk
├── Distance
```

The returned distance can be used by downstream libraries for ranking or filtering.

---

# Delete Operations

The library supports deleting stored documents by their document identifier.

```text
Document ID
      │
      ▼
Find Matching Objects
      │
      ▼
Delete Objects
```

Only objects belonging to the specified document are removed.

---

# Public API

## Initialize Collection

```ts
initialize(): Promise<void>
```

Ensures the required collection exists.

---

## Store Chunks

```ts
store(chunks: Chunk[]): Promise<void>
```

Stores semantic chunks together with their embeddings.

---

## Search

```ts
search(
  query: string,
  limit?: number,
  documentId?: string,
): Promise<(StoredChunk & { distance: number | undefined })[]>
```

Performs semantic vector search and returns the most relevant chunks. When `documentId` is supplied, results are filtered to that document.

---

## List Documents

```ts
listDocuments(): Promise<StoredDocument[]>
```

Groups stored chunks by document ID and returns each indexed document's source, title, and chunk count.

---

## Delete Document

```ts
delete(documentId: string): Promise<void>
```

Deletes all chunks associated with the specified document.

---

# Design Principles

- Maintain a single shared Weaviate client.
- Lazily initialize the client.
- Automatically create collections when required.
- Store embeddings together with semantic chunks.
- Use batch insertion for improved performance.
- Retrieve documents using vector similarity search.
- Keep database implementation isolated from application logic.

---

# Responsibilities

This library is responsible for:

- Creating and managing the Weaviate client
- Initializing collections
- Storing semantic chunks
- Generating embeddings before storage
- Performing semantic vector search
- Returning ranked search results
- Deleting stored document chunks

This library does **not**:

- Parse Markdown
- Generate semantic chunks
- Perform OCR
- Generate LLM responses
- Construct RAG prompts
- Manage conversation state
