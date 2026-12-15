# Building a Heading-Aware Semantic Chunker for Research Papers

_How I designed a semantic chunking algorithm that preserves document hierarchy instead of splitting text into arbitrary token windows._

---

# Part 2: From Markdown to Semantic Chunks

In Part 1, I described the problem that led me to build a heading-aware semantic chunker.

The key idea was simple:

> **A chunker should understand the structure of a document before deciding where to split it.**

That raises a practical question:

**How do we turn a Markdown document into chunks while preserving that structure?**

The solution starts before chunking.

Instead of passing raw Markdown directly into the chunking algorithm, I first transform it into a structured document representation. The chunker can then traverse that structure, keep track of the current heading hierarchy, and build chunks incrementally while respecting the token budget.

The process looks like this:

```text
Markdown
   │
   ▼
Markdown AST
   │
   ▼
Document Tree
   │
   ▼
Recursive Traversal
   │
   ▼
Heading Context
   │
   ▼
Greedy Chunk Packing
   │
   ▼
Semantic Chunks
```

Let's walk through each stage.

---

# 1. Markdown Is the Input, Not the Chunk

The research papers entering my pipeline are first represented as Markdown.

For example:

```markdown
# IoT Communication

## MQTT

MQTT is a lightweight messaging protocol used in IoT systems.

It follows a publish/subscribe communication model.

## CoAP

CoAP is designed for constrained IoT devices.
```

At this stage, the document already contains valuable structural information.

There are:

- headings
- paragraphs
- relationships between sections
- ordering between content blocks

But Markdown is still a serialized representation.

The chunking algorithm needs a structure that it can traverse.

That is where Markdown parsing comes in.

---

# 2. Markdown → Document Structure

The Markdown parser converts the Markdown source into a structured representation.

Conceptually:

```text
Markdown
   │
   ▼
Parser
   │
   ▼
Structured Nodes
```

For the chunker, the important distinction is between **structural nodes** and **content nodes**.

A simplified representation might look like this:

```text
Document
│
├── Heading: IoT Communication
│
├── Heading: MQTT
│
├── Paragraph
│   └── MQTT is a lightweight messaging protocol...
│
├── Paragraph
│   └── It follows a publish/subscribe model...
│
├── Heading: CoAP
│
└── Paragraph
    └── CoAP is designed for constrained devices...
```

The important part isn't the visual representation.

The important part is that the relationships between the elements are now explicit.

The chunker no longer needs to guess where a section starts.

It can inspect the document structure directly.

---

# 3. Why a Tree?

Research papers naturally form a hierarchy.

Consider:

```text
# IoT Communication

## MQTT

### Publish/Subscribe

### Quality of Service

## CoAP

### Request/Response
```

This can be represented as:

```text
IoT Communication
│
├── MQTT
│   ├── Publish/Subscribe
│   └── Quality of Service
│
└── CoAP
    └── Request/Response
```

This structure gives the chunker something extremely valuable:

**context.**

When the traversal reaches `Quality of Service`, it knows that the current path is:

```text
IoT Communication
→ MQTT
→ Quality of Service
```

That information can be carried into the generated chunk.

---

# 4. Recursive Traversal

Once the document has been converted into a hierarchical structure, the next problem is traversal.

A research paper can contain an arbitrary number of nested sections.

For example:

```text
IoT
└── Communication
    └── MQTT
        └── Quality of Service
            └── Message Delivery
```

A recursive traversal is a natural fit for this structure.

Conceptually:

```text
visit(node)

    process current node

    for each child
        visit(child)
```

The important part is that traversal maintains the current document context.

As we move deeper into the tree:

```text
IoT
```

becomes:

```text
IoT
→ Communication
```

then:

```text
IoT
→ Communication
→ MQTT
```

and finally:

```text
IoT
→ Communication
→ MQTT
→ Quality of Service
```

When traversal moves back up the tree, the corresponding context is removed.

This gives the chunker a reliable representation of **where the current content belongs**.

---

# 5. The Heading Stack

This is one of the most important pieces of the design.

While traversing the document, I maintain the current heading hierarchy as a stack.

Consider:

```text
# IoT Communication

## MQTT

### Quality of Service

MQTT QoS defines different delivery guarantees.
```

When the traversal reaches the paragraph, the heading stack conceptually contains:

```text
[
  "IoT Communication",
  "MQTT",
  "Quality of Service"
]
```

The paragraph therefore isn't treated as isolated text.

It is understood in its current document context.

If traversal then moves to:

```text
## CoAP
```

the stack changes to:

```text
[
  "IoT Communication",
  "CoAP"
]
```

The previous MQTT context is no longer active.

This is important because heading hierarchy isn't global metadata.

It represents the **current location within the document**.

---

# 6. Heading Context Becomes Part of the Chunk

This is where heading-aware chunking becomes different from simply splitting text.

Suppose the source contains:

```text
# IoT Communication

## MQTT

### Quality of Service

MQTT QoS defines different delivery guarantees.
```

A plain text chunk might contain only:

```text
MQTT QoS defines different delivery guarantees.
```

The semantic chunk can preserve the hierarchy:

```text
IoT Communication
MQTT
Quality of Service

MQTT QoS defines different delivery guarantees.
```

Now the retrieved text carries the context that the original document provided.

The heading isn't just formatting anymore.

It becomes part of the semantic representation used for retrieval.

---

# 7. Greedy Chunk Packing

Once the document structure and heading context are available, we can start generating chunks.

The chunker still needs to respect a token budget.

But instead of blindly splitting every fixed number of tokens, the algorithm builds a chunk incrementally.

The basic idea is:

```text
Start Chunk
    │
    ▼
Add semantic content
    │
    ▼
Count tokens
    │
    ├── Fits → Continue
    │
    └── Exceeds → Finalize chunk
```

This is a **greedy packing strategy**.

The algorithm keeps adding content while the resulting chunk remains within the configured token limit.

---

# 8. An Example of Greedy Packing

Imagine the configured chunk limit allows approximately this amount of content:

```text
[ Token Budget ]
```

The current section contains:

```text
Paragraph A
Paragraph B
Paragraph C
Paragraph D
```

The chunker evaluates them progressively.

```text
Chunk

+ Paragraph A
        ↓
Fits

+ Paragraph B
        ↓
Fits

+ Paragraph C
        ↓
Fits

+ Paragraph D
        ↓
Too large
```

At that point, the current chunk is finalized.

The next chunk starts from the content that could not fit.

Conceptually:

```text
Chunk 1
├── Heading context
├── Paragraph A
├── Paragraph B
└── Paragraph C

Chunk 2
├── Heading context
└── Paragraph D
```

The important difference is that the boundary occurs **between semantic units**, rather than in the middle of one.

---

# 9. Token Budget Management

Token limits are still important.

A language model does not consume characters or words directly. It processes tokens.

That means chunk size needs to be measured using the tokenizer rather than relying on character length.

The chunking process therefore continuously asks:

```text
Current content
       +
New content
       │
       ▼
Token count
       │
       ▼
Within budget?
```

If the answer is yes, the content can remain in the current chunk.

If the answer is no, the current chunk is finalized before continuing.

This gives us a useful balance:

```text
Semantic Structure
        +
Token Constraint
        ↓
Practical Chunk
```

The token budget acts as a constraint.

The document structure determines where the algorithm should preferably make a boundary.

---

# 10. What Happens When a Section Is Small?

Not every section needs to become its own chunk.

Consider:

```text
## MQTT

MQTT is a lightweight protocol.

It uses a publish/subscribe model.
```

If the entire section fits inside the configured token budget, there is no reason to split it.

The chunk can contain the complete concept:

```text
IoT Communication
MQTT

MQTT is a lightweight protocol.

It uses a publish/subscribe model.
```

This is one of the main benefits of semantic packing.

The algorithm doesn't split content simply because it encountered another paragraph.

It continues packing while the content remains within the allowed budget.

---

# 11. When a Section Is Larger Than the Budget

The opposite case is more interesting.

A research-paper section may contain a large amount of content:

```text
## Edge Computing

Paragraph 1

Paragraph 2

Paragraph 3

Paragraph 4

Paragraph 5

...
```

If the complete section exceeds the token budget, the chunker needs to divide it.

But it doesn't discard the heading hierarchy.

Instead, multiple chunks can inherit the same heading context:

```text
Chunk 1

Edge Computing
Paragraph 1
Paragraph 2
Paragraph 3
```

```text
Chunk 2

Edge Computing
Paragraph 4
Paragraph 5
Paragraph 6
```

The content is divided because of the token constraint, while the semantic context remains attached to the resulting chunks.

---

# 12. Designing the Chunk Object

After the traversal and packing process, the algorithm needs a consistent representation for each generated chunk.

This is where the chunk object becomes the boundary between the chunking stage and the rest of the RAG pipeline.

Conceptually, a generated chunk contains the information produced by the chunking library:

```text
Semantic Chunk
│
├── Heading Context
│
└── Content
```

The important design decision here is to keep the chunk focused on what the chunking library actually produces.

The chunk isn't responsible for embeddings.

It isn't responsible for vector storage.

It isn't responsible for retrieval.

Those responsibilities belong to later stages of the pipeline.

The chunker's job is simply:

> **Take structured document content and produce semantically meaningful chunks.**

That separation keeps the library reusable.

---

# 13. The Complete Chunk Generation Flow

At this point, the entire algorithm can be visualized as:

```text
Markdown
   │
   ▼
Markdown Parser
   │
   ▼
Document Structure
   │
   ▼
Recursive Traversal
   │
   ▼
Heading Stack
   │
   ▼
Collect Semantic Content
   │
   ▼
Token Count
   │
   ├───────────────┐
   │               │
   ▼               ▼
 Fits           Too Large
   │               │
   ▼               ▼
Continue       Finalize Chunk
   │               │
   │               ▼
   │          Start Next Chunk
   │               │
   └───────┬───────┘
           ▼
    Semantic Chunks
```

The important thing is that there isn't a single rule responsible for chunk quality.

It comes from several smaller decisions working together:

```text
Document Structure
        +
Recursive Traversal
        +
Heading Context
        +
Semantic Boundaries
        +
Token Budget
        ↓
Heading-Aware Semantic Chunks
```

---

# 14. Why This Design Works

The resulting chunk is no longer just a piece of a document.

It represents a **location and concept within the document**.

Compare:

```text
MQTT uses TCP.
```

with:

```text
IoT Communication
MQTT

MQTT uses TCP and supports a publish/subscribe communication model.
```

The second representation carries significantly more information for downstream retrieval.

When that chunk is later converted into an embedding, the embedding represents both the content and the contextual information preserved during chunking.

That is the core idea behind the design.

---

# What I Learned From Building It

The biggest lesson was that semantic chunking isn't primarily about finding the perfect chunk size.

It is about deciding **what should remain together**.

The token budget is important, but it is a constraint rather than the definition of meaning.

The document's own hierarchy provides a much stronger signal.

That led me to a simple design principle:

> **Preserve the structure first. Apply the token constraint second.**

Once the document is represented as a hierarchy, recursive traversal and heading context make it possible to build chunks around the structure that the author already created.

---

# What's Next

The chunker now produces structured semantic units that are ready for the next stage of the RAG pipeline.

But this raises another question:

**How do we make these chunks useful to a retrieval system?**

That's where embeddings enter the picture.

In Part 3, I'll move from chunk generation into the next stage of the pipeline: how these chunks are prepared for embedding, how the chunk representation connects to vector retrieval, and what practical edge cases emerged while building the system.
