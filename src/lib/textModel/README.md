# Text Model

The **Text Model** library provides a shared interface for text embedding and token counting using a single transformer model.

Both operations use the same underlying model to ensure token counts always match the tokenizer used during embedding generation.

The library lazily initializes the model, caches it for reuse, and exposes a lightweight API for downstream libraries.

---

# Why a Shared Text Model?

Several components require access to the embedding model.

- Semantic Chunking needs accurate token counts.
- Vector Database needs embeddings.
- Future retrieval components may require reranking or additional text operations.

Instead of loading multiple models independently, this library provides a single shared instance.

```text
Semantic Chunking
        │
        │ countTokens()
        │
        ▼
      Text Model
        ▲
        │ embed()
        │
Vector Database
```

This ensures consistency while avoiding unnecessary model loading.

---

# Overview

```text
Input Text
     │
     ▼
Validate Input
     │
     ▼
Initialize Model
(if required)
     │
     ▼
───────────────
│             │
▼             ▼
Embed      Count Tokens
│             │
▼             ▼
Vector      Token Count
```

The library exposes two independent operations built on the same transformer model.

---

# Transformer Model

The library uses the following embedding model.

```text
Xenova/bge-large-en-v1.5
```

This model is used for both:

- Embedding generation
- Token counting

Using the same model guarantees that chunk sizes are measured using the exact tokenizer that generates embeddings.

---

# Lazy Initialization

The transformer model is loaded only when it is first needed.

```text
First Request
      │
      ▼
Model Loaded
      │
      ▼
Cache Pipeline
      │
      ▼
Subsequent Requests
      │
      ▼
Reuse Existing Instance
```

The same strategy is applied to both the embedding pipeline and tokenizer.

If initialization fails, the cached promise is cleared so future requests can retry.

---

# Warmup

The library provides a warmup operation to preload both the embedding pipeline and tokenizer.

```text
Application Startup
        │
        ▼
warmup()
        │
        ▼
Load Pipeline
        │
        ▼
Load Tokenizer
        │
        ▼
Ready for Requests
```

This prevents the first real request from paying the model initialization cost.

---

# Embedding Generation

The library generates embeddings using the Hugging Face feature extraction pipeline.

```text
Input Text
      │
      ▼
Validate
      │
      ▼
Feature Extraction
      │
      ▼
Mean Pooling
      │
      ▼
Normalize Vector
      │
      ▼
Embedding
```

The embedding pipeline is configured with:

- Mean pooling
- L2 normalization

The resulting embedding is returned as an array of numbers.

---

# Token Counting

Token counting uses the tokenizer associated with the embedding model.

```text
Input Text
      │
      ▼
Validate
      │
      ▼
Tokenizer
      │
      ▼
Token IDs
      │
      ▼
Count Tokens
```

Unlike estimating token count using characters or words, this library returns the exact number of tokens that the embedding model processes.

This allows downstream libraries to make accurate chunking decisions.

---

# Public API

## Warmup

```ts
warmup(): Promise<void>
```

Preloads the embedding pipeline and tokenizer.

---

## Generate Embedding

```ts
embed(text: string): Promise<number[]>
```

Generates a normalized embedding for the supplied text.

---

## Count Tokens

```ts
countTokens(text: string): Promise<number>
```

Returns the number of tokens produced by the model tokenizer.

---

# Input Validation

Every public operation validates its input.

```text
Input
   │
   ▼
Is Non-empty String?
      │
  Yes │ No
      │
      ▼
 Continue
      │
      ▼
Throw Error
```

Empty or whitespace-only strings are rejected before model execution.

---

# Shared Instance

The library exports a singleton instance.

```text
Application
      │
      ▼
Shared TextModel
      │
      ▼
Single Pipeline
Single Tokenizer
```

This prevents multiple transformer instances from being loaded into memory.

---

# Design Principles

- Load the transformer model only when required.
- Reuse the same pipeline across the application.
- Reuse the same tokenizer across the application.
- Use the same model for embeddings and token counting.
- Retry initialization after failed model loading.
- Validate all public inputs.
- Keep the library independent of vector storage and retrieval.

---

# Responsibilities

This library is responsible for:

- Loading the embedding model
- Loading the tokenizer
- Generating text embeddings
- Counting tokens
- Warming up model resources
- Reusing shared model instances

This library does **not**:

- Parse Markdown
- Perform semantic chunking
- Store vectors
- Perform vector search
- Build RAG prompts
- Generate LLM responses
