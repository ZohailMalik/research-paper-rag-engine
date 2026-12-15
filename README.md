# RAG Engine for Research Papers

![Node.js](https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-5.x-000000?logo=express&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini-3.6_Flash-4285F4?logo=google&logoColor=white)
![Google AI Studio](https://img.shields.io/badge/Google_AI_Studio-Free_Tier-34A853?logo=google&logoColor=white)
![Embeddings](https://img.shields.io/badge/Embeddings-Xenova%2Fbge--large--en--v1.5-orange)
![Weaviate](https://img.shields.io/badge/Vector_DB-Weaviate-00C4B3)
![Semantic Chunking](https://img.shields.io/badge/Chunking-Semantic-blueviolet)
![OCR](https://img.shields.io/badge/OCR-Native_PDF-success)
![RAG](https://img.shields.io/badge/RAG-End--to--End-success)
![Open Source](https://img.shields.io/badge/Open_Source-100%25-success)
![Free Tier](https://img.shields.io/badge/AI-Free_Tier-brightgreen)
![License](https://img.shields.io/badge/License-MIT-green)

A modular **Retrieval-Augmented Generation (RAG)** engine built with **Node.js**, **TypeScript**, and **Express** for ingesting research papers and answering questions using grounded retrieval.

> **✨ Built entirely using free-tier AI services and open-source technologies. No paid LLM or embedding APIs are required to run this project.**

The system converts research papers into structured Markdown, preserves the document hierarchy, generates semantic chunks, indexes them in Weaviate using local embeddings, and retrieves relevant sections to generate citation-backed answers using Gemini.

The architecture follows a **library-first design**, where every stage of the pipeline is implemented as an independent module with a single responsibility.

---

# Features

- Native PDF OCR using Gemini (no PDF-to-image conversion)
- Markdown parsing with preserved heading hierarchy
- Heading-aware semantic chunking
- Token-budget-aware chunk generation
- Local embedding generation using `Xenova/bge-large-en-v1.5`
- Vector search using Weaviate
- Content hash based document deduplication
- Context-grounded answer generation
- Source-aware responses
- Single-page PDF upload, paper selection, and question answering
- Paper-scoped retrieval with full-width answers and matched passages
- Mathematical answer rendering with KaTeX
- Modular library architecture

---

# System Architecture

```text
                           Research Paper (PDF)
                                     │
                                     ▼
                         	Gemini OCR Library
                                     │
                                     ▼
                    	Process Markdown Library
                                     │
                                     ▼
                    	Semantic Chunking Library
                                     │
                                     ▼
                       Text Model Library (Embeddings)
                                     │
                                     ▼
                      	Weaviate Vector Database
                                     ▲
                                     │
                        	User Question
                                     │
                                     ▼
                  Text Model Library (Query Embedding)
                                     │
                                     ▼
                      	Weaviate Vector Search
                                     │
                                     ▼
                           	Retrieved Chunks
                                     │
                                     ▼
                             RAG Library
                                     │
                                     ▼
                         	Gemini Chat Library
                                     │
                                     ▼
                           	Grounded Response
```

---

# Project Structure

```
src
├── index.ts
│
└── lib
    ├── gemini
    ├── process-markdown
    ├── chunk
    ├── textModel
    ├── vector-db
    └── rag
```

---

# Library Overview

| Library            | Responsibility                                                            |
| ------------------ | ------------------------------------------------------------------------- |
| `gemini`           | OCR extraction and chat completion                                        |
| `process-markdown` | Converts Markdown into a hierarchical document tree                       |
| `chunk`            | Generates semantic chunks while preserving document hierarchy             |
| `textModel`        | Generates embeddings and performs token counting                          |
| `vector-db`        | Stores and retrieves semantic chunks using Weaviate                       |
| `rag`              | Retrieves relevant chunks, builds prompts, and generates grounded answers |

Detailed documentation for every library is available inside its respective directory.

| Documentation                                                              |
| -------------------------------------------------------------------------- |
| [`src/lib/gemini/README.md`](src/lib/gemini/README.md)                     |
| [`src/lib/process-markdown/README.md`](src/lib/process-markdown/README.md) |
| [`src/lib/chunk/README.md`](src/lib/chunk/README.md)                       |
| [`src/lib/textModel/README.md`](src/lib/textModel/README.md)               |
| [`src/lib/vector-db/README.md`](src/lib/vector-db/README.md)               |
| [`src/lib/rag/README.md`](src/lib/rag/README.md)                           |

---

# Document Ingestion Pipeline

The ingestion pipeline converts a research paper into searchable semantic chunks.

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
2. Extract structured Markdown using Gemini OCR.
3. Parse Markdown into a hierarchical document tree.
4. Generate semantic chunks.
5. Create embeddings for every chunk.
6. Store chunks and vectors in Weaviate.

---

# Question Answering Pipeline

User questions follow a completely independent retrieval workflow.

```text
User Question
        │
        ▼
Generate Query Embedding
        │
        ▼
Vector Search
        │
        ▼
Retrieve Semantic Chunks
        │
        ▼
Build Context
        │
        ▼
Construct Prompt
        │
        ▼
Gemini Chat
        │
        ▼
Grounded Answer
```

## Processing Steps

1. Convert the user question into an embedding.
2. Retrieve the most relevant semantic chunks.
3. Build readable retrieval context.
4. Generate the final prompt.
5. Ask Gemini using only the retrieved context.
6. Return the generated answer together with supporting search results.

---

# REST API

## RAG Interface

Start the application and open `http://localhost:5000` to upload PDFs, choose an indexed paper, and ask questions from the same page. Retrieval is scoped to the selected paper. The answer and matched passages appear in full-width sections below the upload, paper-selection, and question panels, keeping the workspace layout stable while results load. Mathematical expressions in answers are rendered with KaTeX. Uploads must be PDFs no larger than 15 MB.

## List Indexed Papers

```
GET /ai/documents
```

Returns the indexed PDF source name, document ID, title, and chunk count. The RAG interface uses this list to populate the paper selector.

## Health Check

```
GET /health
```

Returns the application health status.

---

## Ingest Research Paper

Upload a PDF using `POST /ai/ingest` (multipart field name: `file`). The endpoint accepts one PDF at a time, up to 15 MB. Uploaded PDFs are kept in the app-root `uploads/` directory using their SHA-256 document IDs as filenames.

```bash
curl -X POST http://localhost:5000/ai/ingest \
  -F "file=@path/to/your-paper.pdf"
```

---

## Ask Questions

```
POST /ai/rag
```

Example

```bash
curl -X POST http://localhost:5000/ai/rag \
-H "Content-Type: application/json" \
-d '{
  "query":"What transport protocol does MQTT use?",
  "documentId":"<selected-document-id>",
  "limit":5
}'
```

---

# Installation

## Prerequisites

- Node.js 20+
- Docker
- Gemini API Key

---

## Install Dependencies

```bash
npm install
```

---

## Start Weaviate

```bash
docker compose -f docker/docker-compose.yml up -d
```

---

## Configure Environment

Copy the example configuration.

```bash
cp .env.example .env
```

Environment variables

```env
GEMINI_API_KEY=<your-api-key>

WEAVIATE_HOST=localhost

WEAVIATE_PORT=8080

WEAVIATE_COLLECTION_NAME=RagResearchPaper

PORT=5000
```

---

## Start the Server

```bash
npm run dev
```

---

# Engineering Decisions

| Decision                                | Reason                                         |
| --------------------------------------- | ---------------------------------------------- |
| Native PDF OCR                          | Avoid PDF-to-image conversion                  |
| Markdown as intermediate representation | Preserve document structure                    |
| Hierarchical Markdown parsing           | Maintain heading relationships                 |
| Semantic chunking                       | Preserve document meaning                      |
| Greedy chunk packing                    | Maximize chunk utilization within token budget |
| Content hash document IDs               | Prevent duplicate ingestion                    |
| Local embeddings                        | Avoid paid embedding APIs                      |
| Shared tokenizer                        | Accurate token counting                        |
| Batch vector insertion                  | Efficient indexing                             |
| Modular libraries                       | Single responsibility and easier maintenance   |

---

# Technologies

| Component         | Technology               |
| ----------------- | ------------------------ |
| Language          | TypeScript               |
| Runtime           | Node.js                  |
| Web Framework     | Express                  |
| OCR & Chat        | Gemini                   |
| Markdown Parser   | Unified + Remark         |
| Semantic Chunking | Custom Implementation    |
| Embedding Model   | Xenova/bge-large-en-v1.5 |
| Vector Database   | Weaviate                 |

---

# Design Principles

- Modular architecture
- Single responsibility libraries
- Implementation-driven design
- Semantic document understanding
- Grounded answer generation
- Reusable components
- Lazy resource initialization
- Clear separation of concerns

---

# Available Capabilities

- Upload PDFs through the web interface or `POST /ai/ingest`; uploads are OCR-processed, chunked, and indexed.
- Keep uploaded PDF originals in the app-root `uploads/` directory, named by document ID.
- Index multiple PDFs and browse them through the paper selector or `GET /ai/documents`.
- Scope semantic retrieval to the selected paper using its `documentId`.

## Current Limitations

- The API does not implement authentication or authorization.
- Conversation history is not maintained between requests.

---

# Future Improvements

- Hybrid keyword + semantic search
- Additional metadata filters
- Streaming responses
- Citation confidence scores
- Research Assistant with conversational memory
- Multi-modal document support

---

# Security Notice

This project is intended for local development and experimentation.

The exposed endpoints do not implement authentication or authorization. Secure the API before deploying it to a production environment.
