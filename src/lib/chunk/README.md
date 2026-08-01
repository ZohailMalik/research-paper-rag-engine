# Semantic Chunking

The **Semantic Chunking** library transforms a parsed `MarkdownDocument` into retrieval-ready semantic chunks.

Unlike fixed-size chunking, this implementation preserves document structure by traversing the heading hierarchy and grouping logically related blocks together. Each generated chunk contains sufficient section context to improve embedding quality and downstream retrieval.

---

# Why Semantic Chunking?

Most Retrieval-Augmented Generation (RAG) systems use fixed-size chunking.

### Traditional Chunking

```
Chunk 1

Edge computing reduces communication latency by
processing sensor data closer to the source.

-------------------- Split --------------------

Chunk 2

...allowing IoT gateways to make real-time decisions
without relying entirely on cloud infrastructure.
```

The sentence and its supporting context are separated, reducing retrieval quality.

### Semantic Chunking

```
Heading

Edge Computing

Content

Edge computing reduces communication latency by
processing sensor data closer to the source,
allowing IoT gateways to make real-time decisions
without relying entirely on cloud infrastructure.
```

The complete concept remains together as a single chunk.

---

# Overview

The chunker receives a parsed `MarkdownDocument` from the `process-markdown` library and generates a collection of semantic chunks.

```
MarkdownDocument
        │
        ▼
Traverse Document Hierarchy
        │
        ▼
Split Oversized Blocks
        │
        ▼
Greedy Chunk Packing
        │
        ▼
Attach Heading Context
        │
        ▼
Generate Chunks
```

---

# Chunking Strategy

The chunker processes the document recursively.

For each section:

1. Traverse the document hierarchy.
2. Process all blocks within the current section.
3. Group consecutive blocks into a chunk.
4. Respect the maximum token budget.
5. Continue recursively for child sections.

Each section is processed independently, preserving the logical structure of the original document.

---

# Recursive Section Traversal

Given a document structure like:

```
IoT Communication Protocols

├── Introduction
│
├── Application Layer
│     ├── MQTT
│     ├── CoAP
│
├── Transport Layer
│
└── Conclusion
```

The chunker recursively walks each section in reading order.

This ensures the generated chunks preserve the document hierarchy.

---

# Greedy Chunk Packing

Chunks are generated using a greedy packing algorithm.

```
Paragraph (120 tokens)
		↓
Paragraph (160 tokens)
		↓
Paragraph (180 tokens)
		↓
Table (80 tokens)
```

As long as adding the next block does not exceed the maximum token budget, it is added to the current chunk.

If adding another block exceeds the limit, the current chunk is finalized and a new chunk begins.

```
	Current Chunk
	  	 ↓
Will next block exceed MAX_CHUNK_TOKENS?
         │
   No ───┴─── Yes
   │           │
Add Block   Finalize Chunk
               │
               ▼
         Start New Chunk
```

The token budget is calculated using the tokenizer provided by `textModel.countTokens()` rather than an estimated word count.

---

# Oversized Block Handling

Paragraphs are considered indivisible semantic units.

If a paragraph exceeds the token budget, it remains intact.

Lists and tables are treated differently because their items are independent semantic units.

Oversized lists are split at item boundaries.

```
Large List

•Item 1
•Item 2
•Item 3

	↓
List Chunk 1
	↓
List Chunk 2
```

Oversized tables are split at row boundaries.

```
Large Table
	↓

Row 1
Row 2
Row 3

────────────

Chunk 1
	↓

Row 4
Row 5
Row 6

────────────

Chunk 2
```

This preserves semantic meaning while ensuring generated chunks remain within the configured token budget.

---

# Heading Context

Each generated chunk includes the complete heading path.

Instead of embedding only the body text:

```
CoAP is a lightweight protocol...
```

the chunk stores:

```
IoT Communication Protocols

Application Layer

CoAP

CoAP is a lightweight protocol...
```

Including the heading hierarchy improves retrieval because the embedding contains both the section title and its content.

---

# Table Serialization

Tables are converted into readable text before chunk generation.

Instead of embedding raw objects:

```json
{
  "Protocol": "MQTT",
  "Transport": "TCP",
  "Pattern": "Publish/Subscribe"
}
```

the table becomes:

```
Protocol: MQTT
Transport: TCP
Pattern: Publish/Subscribe
```

Each row is converted into a readable key-value representation before becoming part of the chunk.

---

# Chunk Structure

Each generated chunk follows the structure below.

```ts
interface Chunk {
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
```

| Field             | Description                                           |
| ----------------- | ----------------------------------------------------- |
| `id`              | Unique chunk identifier                               |
| `documentId`      | Identifier of the source document                     |
| `title`           | Document title                                        |
| `headings`        | Heading hierarchy for the chunk                       |
| `content`         | Text content used for embedding                       |
| `blockTypes`      | Types of Markdown blocks contained in the chunk       |
| `tokenCount`      | Token count calculated using the configured tokenizer |
| `metadata.source` | Original document source                              |

---

# Example

## Input

```md
# IoT Communication Protocols

## Application Layer

CoAP is a lightweight protocol designed for constrained IoT devices.

MQTT follows a publish/subscribe messaging model.

| Protocol | Transport |
| -------- | --------- |
| MQTT     | TCP       |
| CoAP     | UDP       |
```

↓

## Generated Chunk

```
IoT Communication Protocols

Application Layer

CoAP is a lightweight protocol designed for constrained IoT devices.

MQTT follows a publish/subscribe messaging model.

Protocol: MQTT
Transport: TCP

Protocol: CoAP
Transport: UDP
```

The heading hierarchy, paragraphs, and serialized table remain together as a single semantic chunk.

---

# Design Principles

- Traverse the document recursively.
- Preserve the original document hierarchy.
- Keep paragraphs intact.
- Split oversized lists by item.
- Split oversized tables by row.
- Pack blocks greedily within the configured token budget.
- Prepend heading hierarchy to every chunk.
- Use the actual tokenizer for token counting.

---

# Responsibilities

This library is responsible for:

- Traversing a parsed `MarkdownDocument`
- Creating semantic chunks
- Preserving heading hierarchy
- Splitting oversized lists
- Splitting oversized tables
- Serializing tables into readable text
- Counting tokens using the configured tokenizer
- Producing retrieval-ready chunks

This library does **not** parse Markdown, generate embeddings, or perform vector retrieval.
