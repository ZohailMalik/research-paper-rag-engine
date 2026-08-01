## Cost-Effective Architecture

One of the primary goals of this project is to build a **production-ready Research Paper RAG engine using only free-tier AI services and open-source components**.

The entire pipeline—from OCR to embedding generation and answer generation—can be run without paid AI APIs.

| Component       | Technology                          | Cost           |
| --------------- | ----------------------------------- | -------------- |
| OCR             | Gemini 3.6 Flash (Google AI Studio) | ✅ Free Tier   |
| LLM             | Gemini 3.6 Flash (Google AI Studio) | ✅ Free Tier   |
| Embedding Model | `Xenova/bge-large-en-v1.5`          | ✅ Open Source |
| Tokenizer       | `Xenova/bge-large-en-v1.5`          | ✅ Open Source |
| Vector Database | Weaviate Community Edition          | ✅ Open Source |
| Markdown Parser | Unified + Remark                    | ✅ Open Source |
| Runtime         | Node.js                             | ✅ Open Source |
| Language        | TypeScript                          | ✅ Open Source |
| Web Framework   | Express                             | ✅ Open Source |

> **Note**
>
> At the time of writing, **Gemini 3.6 Flash** is available through **Google AI Studio** with a generous **free tier**, making it suitable for development, learning, and small-to-medium RAG workloads without requiring a paid LLM subscription.

### Why This Stack?

Compared to many RAG implementations that depend on paid embedding APIs or commercial LLMs, this project demonstrates that a complete research paper retrieval system can be built using freely available technologies while maintaining a modular and production-oriented architecture.

The only operational cost you may incur is if your application exceeds the usage limits of the **Google AI Studio free tier** or if you choose to replace any of the open-source components with managed cloud services in the future.
