# Gemini Client

The **Gemini** library provides a lightweight wrapper around the Gemini `generateContent` REST API.

It exposes two independent clients:

- **GeminiOcrClient** – Extracts structured Markdown from PDF or PNG documents.
- **GeminiChatClient** – Sends prompts to Gemini and returns generated responses.

Both clients communicate directly with the Gemini REST endpoint using **Axios**.

---

# Overview

```text
                    Request
                       │
                       ▼
             	Input Validation
                       │
                       ▼
           		Build REST Payload
                       │
                       ▼
        	   POST /generateContent
                       │
                       ▼
          		Parse API Response
                       │
                       ▼
              	Return Result
```

Each client follows the same request lifecycle while serving different purposes.

---

# Library Structure

```text
Gemini Client

├── GeminiOcrClient
│      └── extractText()
│
└── GeminiChatClient
       └── chat()
```

Both clients use the same Gemini model and REST endpoint but construct different request payloads.

---

# Gemini OCR Client

The `GeminiOcrClient` extracts structured Markdown from research papers.

Unlike traditional OCR pipelines that first convert PDFs into page images, this implementation sends the original PDF directly to Gemini.

Gemini natively understands PDF documents, eliminating the need for page rendering.

---

# OCR Workflow

```text
          PDF / PNG Buffer
                  │
                  ▼
          Validate Input
                  │
                  ▼
      	Detect File Type
        	(Magic Bytes)
                  │
                  ▼
      	Convert to Base64
                  │
                  ▼
 	Add Extraction Prompt
                  │
                  ▼
	POST generateContent API
                  │
                  ▼
 		Extract Markdown
                  │
                  ▼
		Return Markdown
```

---

# File Type Detection

The OCR client determines the document type by inspecting the file signature (magic bytes).

It never relies on a caller-provided MIME type.

```text
Input Buffer
      │
      ▼
Read Magic Bytes
      │
      ├──────────────┐
      │              │
      ▼              ▼
    %PDF         PNG Header
      │              │
      ▼              ▼
application/pdf   image/png
```

If neither signature matches, the request is rejected before calling Gemini.

Supported formats:

- PDF
- PNG

---

# OCR Extraction Prompt

Every OCR request uses a fixed extraction prompt to ensure consistent output.

```text
Extract this document into Markdown.

Requirements:
- Preserve headings
- Preserve paragraphs
- Preserve tables as Markdown tables
- Preserve bullet lists
- Preserve equations
- Preserve reading order
- Output ONLY markdown.
```

Using a fixed prompt ensures all downstream libraries receive documents in a predictable Markdown format.

---

# OCR Request Flow

The request payload consists of two parts:

```text
		Document
      		│
      		▼
	Base64 Encoded File + Extraction Prompt
      		│
      		▼
	Gemini generateContent API
```

The document is transmitted using `inlineData`, while the extraction instructions are provided as plain text.

---

# Gemini Chat Client

The `GeminiChatClient` sends a plain-text prompt to Gemini and returns the generated response.

Unlike the OCR client, it does not process files.

It assumes the caller has already constructed the complete prompt.

---

# Chat Workflow

```text
Prompt
   │
   ▼
Validate Prompt
   │
   ▼
POST generateContent API
   │
   ▼
Extract Response Text
   │
   ▼
Return Response
```

The client performs no prompt engineering or context construction.

Its responsibility is limited to sending the supplied prompt to Gemini.

---

# Error Handling

Both clients follow the same validation and error handling strategy.

```text
Input
   │
   ▼
Validate
   │
   ▼
Gemini API
   │
   ├──────────────┐
   │              │
 Success        Failure
   │              │
   ▼              ▼
Return Text   Throw Error
```

Validation includes:

- Empty document buffer
- Unsupported file format
- Empty prompt

If the Gemini API returns an error, the HTTP status code and response body are included in the thrown exception.

---

# Configuration

The library uses the following environment variable:

| Variable         | Description    |
| ---------------- | -------------- |
| `GEMINI_API_KEY` | Gemini API key |

Current model:

```text
gemini-3.6-flash
```

All requests are sent to the Gemini `generateContent` REST endpoint.

---

# Public API

## OCR Client

```ts
extractText(fileBuffer: Buffer): Promise<string>
```

Extracts Markdown from a PDF or PNG document.

---

## Chat Client

```ts
chat(prompt: string): Promise<string>
```

Sends a prompt to Gemini and returns the generated response.

---

# Design Decisions

| Decision                | Purpose                                       |
| ----------------------- | --------------------------------------------- |
| Native PDF support      | Avoid PDF-to-image conversion                 |
| Magic byte detection    | Prevent incorrect MIME types                  |
| Fixed extraction prompt | Produce consistent Markdown                   |
| Direct REST integration | No SDK dependency                             |
| Shared Gemini endpoint  | Reuse the same API for OCR and chat           |
| Thin client design      | Keep prompt construction outside this library |

---

# Responsibilities

This library is responsible for:

- Validating OCR and chat inputs
- Detecting supported document types
- Encoding documents as Base64
- Building Gemini REST API requests
- Sending OCR requests
- Sending chat requests
- Parsing Gemini responses
- Returning extracted Markdown or generated text
- Propagating API errors

This library does **not**:

- Parse Markdown
- Chunk documents
- Generate embeddings
- Perform vector search
- Build RAG prompts
- Manage conversation history
- Store extracted documents
