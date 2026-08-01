# Process Markdown

The **Process Markdown** library converts Markdown into a structured document tree that preserves the logical hierarchy of the document.

Instead of treating Markdown as plain text, the library parses it into a tree of sections, paragraphs, tables, and lists. This structured representation becomes the input for the Semantic Chunking library.

---

# Why Parse Markdown?

A Markdown document is inherently hierarchical.

```md
# IoT Communication Protocols

## Application Layer

MQTT follows a publish/subscribe messaging model.

## Transport Layer

TCP provides reliable communication.
```

Treating the document as plain text loses this hierarchy.

This library preserves the structure by building a nested document tree.

```text
IoT Communication Protocols

├── Application Layer
│     └── Paragraph
│
└── Transport Layer
      └── Paragraph
```

Each section maintains its own content and child sections, making downstream semantic chunking significantly more accurate.

---

# Processing Workflow

```text
           Markdown
               │
               ▼
      Parse Markdown
      (Unified + Remark)
               │
               ▼
      Generate Markdown AST
               │
               ▼
      Traverse AST Nodes
               │
               ▼
     Build Section Tree
               │
               ▼
 Convert Markdown Blocks
               │
               ▼
     MarkdownDocument
```

The output of this library is a structured `MarkdownDocument`.

---

# Parser

The library uses the **Unified** ecosystem to parse Markdown into an Abstract Syntax Tree (AST).

## Packages

- `unified`
- `remark-parse`
- `remark-gfm`

GitHub Flavoured Markdown support enables parsing of tables, task lists, and other GFM syntax without additional processing.

---

# Heading Hierarchy

The parser constructs a nested section tree by tracking heading levels.

Example Markdown

```md
# IoT Communication Protocols

## Application Layer

### MQTT

### CoAP

## Transport Layer
```

↓

Generated Structure

```text
IoT Communication Protocols

├── Application Layer
│     ├── MQTT
│     └── CoAP
│
└── Transport Layer
```

Each heading becomes a `MarkdownSection`.

Child sections are attached to their nearest shallower heading.

---

# Stack-Based Section Construction

The hierarchy is constructed using a section stack.

```text
Read Heading
      │
      ▼
Compare Heading Level
      │
      ▼
Pop Previous Sections
(if necessary)
      │
      ▼
Create New Section
      │
      ▼
Attach to Parent
      │
      ▼
Push onto Stack
```

This allows the parser to correctly handle nested heading levels while preserving document order.

---

# Supported Markdown Blocks

The parser converts supported Markdown nodes into strongly typed blocks.

| Markdown Element | Output Block             |
| ---------------- | ------------------------ |
| Paragraph        | `MarkdownParagraphBlock` |
| Table            | `MarkdownTableBlock`     |
| List             | `MarkdownListBlock`      |

Unsupported Markdown nodes are ignored.

---

# Paragraph Processing

Paragraphs are converted into plain text blocks.

Input

```md
Edge computing reduces communication latency by processing data closer to IoT devices.
```

↓

Output

```ts
{
    type: "paragraph",
    text: "Edge computing reduces communication latency by processing data closer to IoT devices."
}
```

---

# Table Processing

Markdown tables are converted into structured row objects.

Input

```md
| Protocol | Transport |
| -------- | --------- |
| MQTT     | TCP       |
| CoAP     | UDP       |
```

↓

Output

```ts
{
    type: "table",
    rows: [
        {
            Protocol: "MQTT",
            Transport: "TCP"
        },
        {
            Protocol: "CoAP",
            Transport: "UDP"
        }
    ]
}
```

The first row becomes the table header, while each subsequent row is mapped into a key-value object.

---

# List Processing

Markdown lists are converted into structured list blocks.

Input

```md
- MQTT
- CoAP
- HTTP
```

↓

Output

```ts
{
    type: "list",
    ordered: false,
    items: [
        "MQTT",
        "CoAP",
        "HTTP"
    ]
}
```

Ordered lists preserve their ordering information.

---

# Plain Text Extraction

Inline Markdown formatting is removed during parsing.

Example

```md
**MQTT** is a lightweight messaging protocol used in _IoT_ applications.
```

↓

Output

```text
MQTT is a lightweight messaging protocol used in IoT applications.
```

Formatting such as bold, italic, and links is resolved into plain text while preserving the original reading order.

---

# Document Structure

The parser produces a `MarkdownDocument`.

```ts
interface MarkdownDocument {
  title: string;
  blocks: MarkdownBlock[];
  children: MarkdownSection[];
}
```

Each section follows the structure below.

```ts
interface MarkdownSection {
  heading: string;
  level: number;
  blocks: MarkdownBlock[];
  children: MarkdownSection[];
}
```

Supported block types:

```ts
MarkdownParagraphBlock;

MarkdownTableBlock;

MarkdownListBlock;
```

---

# End-to-End Example

## Input

```md
# IoT Communication Protocols

## Application Layer

MQTT follows a publish/subscribe messaging model.

| Protocol | Transport |
| -------- | --------- |
| MQTT     | TCP       |

- Lightweight
- Reliable
```

↓

## Generated Document

```text
Title

IoT Communication Protocols

Section

Application Layer

Blocks

Paragraph

Table

List
```

The hierarchy and content are preserved exactly as they appear in the original Markdown document.

---

# Design Principles

- Preserve document hierarchy.
- Build nested section trees.
- Convert Markdown into strongly typed objects.
- Preserve document order.
- Normalize inline formatting into plain text.
- Support GitHub Flavoured Markdown.
- Produce structured output suitable for downstream semantic chunking.

---

# Responsibilities

This library is responsible for:

- Parsing Markdown
- Building a hierarchical document tree
- Constructing nested sections
- Converting paragraphs into text blocks
- Converting tables into structured row objects
- Converting lists into structured list objects
- Producing a `MarkdownDocument`

This library does **not**:

- Perform semantic chunking
- Count tokens
- Generate embeddings
- Store vectors
- Perform retrieval
- Generate LLM responses
