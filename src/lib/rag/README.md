# Retrieval-Augmented Generation (RAG)

The **RAG** library orchestrates the Retrieval-Augmented Generation workflow by combining semantic search with Large Language Model (LLM) generation.

Rather than allowing the LLM to answer from its pretrained knowledge, this library retrieves the most relevant document chunks, constructs a structured prompt, and instructs Gemini to answer **only** from the supplied context.

---

# Why Retrieval-Augmented Generation?

Large Language Models can generate convincing answers even when the information is not present in your documents.

This library prevents hallucinations by grounding every response in retrieved document content.

### Without RAG

```
Question

Which transport protocol does MQTT use?
↓
LLM
MQTT uses TCP.
```

Although the answer may be correct, it comes from the model's internal knowledge rather than your document collection.

### With RAG

```text
Question

Which transport protocol does MQTT use?

        │
        ▼

Retrieve Relevant Chunks

        │
        ▼

Build Context

        │
        ▼

	Gemini

        │
        ▼

Answer ONLY from Context

        │
        ▼

Include Source Citation
```

If the retrieved context does not contain the answer, Gemini is explicitly instructed to respond:

```
I don't have enough information to answer that.
```

---

# Workflow

```text
User Question
       │
       ▼
Vector Search
(vectorDb.search)
       │
       ▼
Retrieved Chunks
       │
       ▼
Build Context
       │
       ▼
Build Prompt
       │
       ▼
Gemini Chat
       │
       ▼
Answer + Retrieved Chunks
```

This library orchestrates the complete retrieval and generation workflow.

---

# Query Processing

The public API accepts a natural language question.

```ts
ask(
  query: string,
  limit?: number,
  documentId?: string,
): Promise<RagAnswer>
```

Before retrieval begins, the library validates that the query is a non-empty string. When a `documentId` is provided, retrieval is restricted to that indexed document.

Invalid queries are rejected immediately.

---

# Semantic Retrieval

Relevant document chunks are retrieved through the Vector Database library.

```text
	Question
      │
      ▼
vectorDb.search()
      │
      ▼
Relevant Chunks
```

The optional `limit` parameter controls the maximum number of chunks retrieved.

The retrieval implementation itself belongs to the Vector Database library.

---

# Context Construction

Retrieved chunks are transformed into a human-readable context before being sent to Gemini.

Instead of passing raw JSON:

```json
{
  "title": "...",
  "headings": [],
  "content": "..."
}
```

the library generates structured context.

```text
Document 1

Title:
IoT Communication Protocols

Section:
Application Layer
> MQTT

Content:
MQTT follows a publish/subscribe messaging model...
```

Each retrieved document is separated using a visual divider.

```text
-------------------
```

This improves readability for the language model.

---

# Heading Normalization

Each chunk already contains its heading hierarchy within `content`.

During prompt construction, the library removes this duplicated heading prefix so that headings appear only once.

Instead of:

```text
Section

Application Layer

MQTT

Content

Application Layer

MQTT

MQTT follows...
```

the generated context becomes:

```text
Section

Application Layer

MQTT

Content

MQTT follows...
```

This produces a cleaner prompt while preserving document structure.

---

# Prompt Construction

The final prompt is composed of three parts.

```text
System Prompt
        │
        ▼
Retrieved Context
        │
        ▼
User Question
```

The generated prompt follows this structure.

```text
<System Prompt>

<context>

Retrieved Documents

</context>

Question:

User Question
```

The system prompt instructs Gemini to:

- Answer only from the supplied context.
- Never use outside knowledge.
- Never guess missing information.
- Keep responses concise.
- Include document title and section headings as citations.

---

# Source Citations

Every response is expected to include a **Source** section.

Example

```text
MQTT uses TCP.

Source:
IoT Communication Protocols
→ Application Layer
→ MQTT
```

The section headings are copied directly from the retrieved chunk hierarchy.

---

# Response Structure

The library returns both the generated answer and the retrieved search results.

```ts
interface RagAnswer {
  results: (StoredChunk & {
    distance: number | undefined;
  })[];
  answer: string;
}
```

This allows callers to inspect both the LLM response and the supporting retrieved chunks.

---

# End-to-End Example

Question

```text
Which protocol follows the publish/subscribe messaging model?
```

↓

Retrieved Context

```text
Document 1

Title:
IoT Communication Protocols

Section:
Application Layer
> MQTT

Content:
MQTT follows a publish/subscribe messaging model.
```

↓

Generated Answer

```text
MQTT follows a publish/subscribe messaging model.

Source:
IoT Communication Protocols
→ Application Layer
→ MQTT
```

---

# Design Principles

- Validate every user query.
- Retrieve only the most relevant chunks.
- Present readable context instead of raw JSON.
- Remove duplicated heading information.
- Separate context construction from prompt generation.
- Ground every answer in retrieved documents.
- Require source citations.
- Instruct the LLM to avoid hallucinations.

---

# Responsibilities

This library is responsible for:

- Validating user queries
- Retrieving relevant document chunks
- Building readable context
- Constructing the final LLM prompt
- Invoking the Gemini Chat client
- Returning both the generated answer and retrieved chunks

This library does **not**:

- Generate embeddings
- Perform OCR
- Parse Markdown
- Create semantic chunks
- Manage the vector database
- Store documents
