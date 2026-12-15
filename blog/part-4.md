# Building a Research Paper RAG Engine: From Documents to Intelligent Retrieval

## Part 4: From Retrieved Chunks to Grounded Answers

In Part 3, I followed a question from text to an embedding and into Weaviate. The search returns the nearest stored chunks, including their document properties and distance values.

Those results are not yet an answer.

The RAG library takes the next step: it formats the retrieved chunks as context, combines that context with the question and answer instructions, and sends the completed prompt to Gemini.

```text
User Question
      │
      ▼
Vector Search
      │
      ▼
Retrieved Chunks
      │
      ▼
Formatted Context
      │
      ▼
Prompt + Question
      │
      ▼
Gemini
      │
      ▼
Answer and Retrieval Results
```

---

# 1. The RAG Library Orchestrates the Answer

The RAG library coordinates the steps after a question arrives:

```ts
const results = await vectorDb.search(query, limit);
const context = this.buildContext(results);
const prompt = this.buildPrompt(context, query);
const answer = await geminiChat.chat(prompt);

return { results, answer };
```

Vector search remains the responsibility of the vector database library. The Gemini client sends a prompt and returns generated text. The RAG library connects them by transforming search results into prompt context.

The public method is:

```ts
ask(query: string, limit?: number): Promise<RagAnswer>
```

It rejects a query that is not a non-empty string before searching.

---

# 2. Turning Search Results into Readable Context

The retrieved chunks contain structured properties. The RAG library formats each result with a document number, title, section, and content:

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

The context builder includes the chunk title, its heading path, and its text body. The heading path is rendered with `>` markers according to heading depth.

---

# 3. Building the Prompt

The RAG library builds one plain-text prompt containing three parts:

```text
Answer instructions
        │
        ▼
Retrieved context
        │
        ▼
User question
```

The context is wrapped in `<context>` tags, followed by a `Question:` label:

```text
[Answer instructions]

<context>
[Formatted retrieved chunks]
</context>

Question:
[User question]
```

These are text markers inside the prompt. The Gemini client sends the whole prompt as a text part to the `generateContent` endpoint; prompt construction itself is done by the RAG library.

---

# 4. Instructions for Answering from Context

The prompt tells Gemini to:

- answer using only the supplied context
- say “I don't have enough information to answer that” if the context does not contain the answer
- respond directly and concisely
- add a `Source:` section after the answer
- cite the document title and section headings as shown in the context

For section headings, the requested format prefixes each heading with `→`:

```text
MQTT uses a publish/subscribe messaging model.

Source:
IoT Communication Protocols
→ Application Layer
→ MQTT
```

These are instructions in the prompt, not a separate validation step in the application. The generated response comes from Gemini, so the code does not independently verify that every answer is supported or that every requested citation is present.

---

# 5. Sending the Prompt to Gemini

The Gemini chat client accepts the complete prompt as a non-empty string and sends it in a `generateContent` request.

```text
Complete prompt
      │
      ▼
Gemini chat client
      │
      ▼
generateContent
      │
      ▼
Response text
```

The chat client extracts text from the first candidate's first content part and returns it to the RAG library. It does not construct context or add its own answer instructions; those are already part of the prompt.

---

# 6. Returning the Answer and Evidence

The RAG library returns both the generated answer and the retrieved search results:

```ts
interface RagAnswer {
  results: (StoredChunk & { distance: number | undefined })[];
  answer: string;
}
```

The HTTP endpoint responds with `answer` and `results`. Each result has this TypeScript shape:

```ts
{
  answer: string;
  results: Array<{
    id: string;
    distance: number | undefined;
    chunk: {
      chunkId: string;
      documentId: string;
      title: string;
      headings: string[];
      content: string;
      blockTypes: string[];
      tokenCount: number;
      metadata: { source: string };
    };
  }>;
}
```

The answer is generated text. The `results` array contains the retrieved chunks and their search distances, allowing the caller to inspect which material was provided as context. If Weaviate does not return a distance, its value is `undefined` in the application and JSON serialization omits that property.

---

# 7. The Complete Question-to-Answer Flow

Putting the stages together:

```text
Question
   │
   ▼
Embed query and search Weaviate
   │
   ▼
Retrieve matching chunks
   │
   ▼
Format title, headings, and body
   │
   ▼
Build prompt with instructions and question
   │
   ▼
Send prompt to Gemini
   │
   ▼
Return answer + retrieved results
```

Retrieval supplies the material. The prompt tells Gemini how to use it. The API response keeps the generated answer alongside the chunks that were retrieved.

---

# What This Stage Adds

The retrieval results become useful to a question-answering flow once they are organized into readable context and passed to the generation step.

In this implementation, the RAG library:

- separates retrieval from answer generation
- formats chunks with their titles and heading paths
- requests a concise answer and source section
- returns the retrieved chunks along with Gemini's response

The source instructions encourage answers to stay tied to the retrieved material, while the returned results make that material available for inspection.

---

# Conclusion

This series followed a research paper from document processing to question answering:

```text
Research Paper
      │
      ▼
Markdown and Semantic Chunks
      │
      ▼
Embeddings and Vector Retrieval
      │
      ▼
Answer Generated from Retrieved Context
```

The interesting part is that the answer is only the final step: underneath it, the system has turned a paper into searchable chunks and brought the relevant evidence back to the question.

Explore the complete source code on [GitHub](https://github.com/ZohailMalik/research-paper-rag-engine).
