# System Architecture

This document describes the overall architecture of the **Research Paper RAG Engine** and explains how the individual libraries collaborate during document ingestion and question answering.

Unlike the library-specific READMEs, this document focuses on the **interaction between libraries**, the overall data flow, and the architectural principles that guide the system design.

---

# Architectural Goals

The architecture is designed around the following principles:

- Modular library-based design
- Single Responsibility Principle
- Clear separation of concerns
- Independent and reusable components
- Implementation-driven architecture
- Grounded Retrieval-Augmented Generation
- Free-tier AI services and open-source technologies

---

# High-Level Architecture

```text
                                   Research Paper (PDF)
                                             │
                                             ▼
                              ┌─────────────────────────┐
                              │ Gemini OCR Library      │
                              │ Extract Markdown        │
                              └─────────────┬───────────┘
                                            │
                                            ▼
                       ┌────────────────────────────────────┐
                       │ Process Markdown Library           │
                       │ Markdown → Document Tree           │
                       └─────────────┬──────────────────────┘
                                     │
                                     ▼
                       ┌────────────────────────────────────┐
                       │ Semantic Chunk Library             │
                       │ Document → Semantic Chunks         │
                       └─────────────┬──────────────────────┘
                                     │
                                     ▼
                       ┌────────────────────────────────────┐
                       │ Text Model Library                 │
                       │ Generate Embeddings                │
                       └─────────────┬──────────────────────┘
                                     │
                                     ▼
                       ┌────────────────────────────────────┐
                       │ Weaviate Vector Database           │
                       │ Store Semantic Chunks              │
                       └────────────────────────────────────┘


                     ================================================


                                User Question
                                     │
                                     ▼
                       ┌────────────────────────────────────┐
                       │ Text Model Library                 │
                       │ Query Embedding                    │
                       └─────────────┬──────────────────────┘
                                     │
                                     ▼
                       ┌────────────────────────────────────┐
                       │ Weaviate Vector Search             │
                       └─────────────┬──────────────────────┘
                                     │
                                     ▼
                       ┌────────────────────────────────────┐
                       │ Retrieved Semantic Chunks          │
                       └─────────────┬──────────────────────┘
                                     │
                                     ▼
                       ┌────────────────────────────────────┐
                       │ RAG Library                        │
                       │ Context + Prompt Construction      │
                       └─────────────┬──────────────────────┘
                                     │
                                     ▼
                       ┌────────────────────────────────────┐
                       │ Gemini Chat Library                │
                       └─────────────┬──────────────────────┘
                                     │
                                     ▼
                               Grounded Response
```

---

# Project Dependency Graph

The application is composed of independent libraries. Each library owns a single responsibility and communicates through well-defined interfaces.

```text
Ingest Document
   │
   ▼
Gemini
   │
   ▼
Process Markdown
   │
   ▼
Semantic Chunk
   │
   ▼
Text Model
   │
   ▼
Weaviate


RAG
 ├────────► Weaviate
 ├────────► Text Model
 └────────► Gemini
```

Dependencies always flow downward.

Low-level libraries remain independent from higher-level orchestration logic.

---

# Document Ingestion Pipeline

The ingestion pipeline transforms a research paper into searchable semantic vectors.

```text
Research Paper (PDF)
        │
        ▼
Gemini OCR
        │
        ▼
Markdown
        │
        ▼
Process Markdown
        │
        ▼
MarkdownDocument
        │
        ▼
Semantic Chunking
        │
        ▼
Semantic Chunks
        │
        ▼
Generate Embeddings
        │
        ▼
Store in Weaviate
```

## Processing Steps

1. Read the research paper.
2. Extract structured Markdown using the Gemini OCR library.
3. Parse Markdown into a hierarchical document structure.
4. Generate semantic chunks while preserving document hierarchy.
5. Generate embeddings for every chunk.
6. Store chunks and embeddings inside Weaviate.

---

# Question Answering Pipeline

User queries follow an independent retrieval workflow.

```text
User Question
        │
        ▼
Generate Query Embedding
        │
        ▼
Semantic Vector Search
        │
        ▼
Retrieve Relevant Chunks
        │
        ▼
Build Retrieval Context
        │
        ▼
Construct Prompt
        │
        ▼
Gemini Chat
        │
        ▼
Grounded Response
```

## Processing Steps

1. Convert the user question into an embedding.
2. Search Weaviate for semantically similar chunks.
3. Build a readable retrieval context.
4. Construct the final prompt.
5. Generate an answer using only the retrieved context.
6. Return the answer together with the supporting search results.

---

# HTTP Request Lifecycle

## Document Ingestion

```text
POST /ai/ingest
        │
        ▼
Gemini OCR
        │
        ▼
Process Markdown
        │
        ▼
Semantic Chunking
        │
        ▼
Text Model
        │
        ▼
Weaviate
        │
        ▼
HTTP Response
```

---

## Question Answering

```text
POST /ai/rag
        │
        ▼
RAG Library
        │
        ▼
Text Model
        │
        ▼
Weaviate
        │
        ▼
Gemini Chat
        │
        ▼
HTTP Response
```

---

# Data Transformation Pipeline

Each stage transforms the document into a richer representation while preserving its semantic meaning.

```text
PDF
 │
 ▼
Markdown
 │
 ▼
MarkdownDocument
 │
 ▼
Semantic Chunks
 │
 ▼
Embeddings
 │
 ▼
Stored Vectors
 │
 ▼
Retrieved Chunks
 │
 ▼
Grounded Answer
```

---

# Library Responsibilities

| Library              | Responsibility                                                      |
| -------------------- | ------------------------------------------------------------------- |
| **Gemini**           | OCR extraction and chat completion                                  |
| **Process Markdown** | Parse Markdown into a hierarchical document tree                    |
| **Semantic Chunk**   | Generate heading-aware semantic chunks                              |
| **Text Model**       | Generate embeddings and count tokens                                |
| **Weaviate**         | Store and retrieve semantic vectors                                 |
| **RAG**              | Retrieve chunks, construct prompts, and generate grounded responses |

Detailed implementation documentation for each library is available in its corresponding `README.md`.

---

# Design Principles

The architecture follows a set of engineering principles to keep the system maintainable and extensible.

- Modular architecture
- Single Responsibility Principle
- Separation of concerns
- Independent libraries
- Shared embedding model and tokenizer
- Retrieval before generation
- Grounded AI responses
- Reusable components
- Lazy initialization
- Free-tier AI services and open-source technologies

---

# Scalability

The current architecture allows additional capabilities to be introduced without modifying the existing libraries.
