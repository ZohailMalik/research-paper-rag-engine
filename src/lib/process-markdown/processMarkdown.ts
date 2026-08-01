import type { List, Paragraph, Root, RootContent, Table } from 'mdast';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';

export interface MarkdownParagraphBlock {
  type: 'paragraph';
  text: string;
}

export interface MarkdownTableBlock {
  type: 'table';
  rows: Record<string, string>[];
}

export interface MarkdownListBlock {
  type: 'list';
  ordered: boolean;
  items: string[];
}

export type MarkdownBlock =
  | MarkdownParagraphBlock
  | MarkdownTableBlock
  | MarkdownListBlock;

export interface MarkdownSection {
  heading: string;
  level: number;
  blocks: MarkdownBlock[];
  children: MarkdownSection[];
}

export interface MarkdownDocument {
  title: string;
  blocks: MarkdownBlock[];
  children: MarkdownSection[];
}

type MarkdownNode = Root | RootContent;

/**
 * MarkdownProcessor parses a Markdown string (e.g. the output of a
 * vision-language model's OCR extraction) into a document tree that
 * mirrors its heading hierarchy: the top-level H1 becomes the document
 * title, and every other heading becomes a section nested under its
 * nearest shallower-level ancestor, holding the paragraphs/tables/lists
 * that appear under it and any deeper subsections.
 */
class MarkdownProcessor {
  private readonly parser = unified().use(remarkParse).use(remarkGfm);

  /**
   * Parses Markdown text into a nested document tree.
   * @param markdown The Markdown text to parse.
   * @returns The document's title and its top-level sections.
   */
  public parse(markdown: string): MarkdownDocument {
    const tree = this.parser.parse(markdown) as Root;

    let title = '';
    const root: MarkdownSection = {
      heading: '',
      level: 0,
      blocks: [],
      children: [],
    };
    // The stack tracks the currently open section at each heading depth,
    // from the document root down to the most recently seen heading —
    // content and new subsections always attach to the top of the stack.
    const sectionStack: MarkdownSection[] = [root];

    for (const node of tree.children) {
      if (node.type === 'heading') {
        if (node.depth === 1 && !title) {
          title = this.getText(node);
          continue;
        }

        while (
          sectionStack.length > 1 &&
          sectionStack[sectionStack.length - 1].level >= node.depth
        ) {
          sectionStack.pop();
        }

        const section: MarkdownSection = {
          heading: this.getText(node),
          level: node.depth,
          blocks: [],
          children: [],
        };
        sectionStack[sectionStack.length - 1].children.push(section);
        sectionStack.push(section);
        continue;
      }

      const block = this.toContentBlock(node);
      if (block) {
        sectionStack[sectionStack.length - 1].blocks.push(block);
      }
    }

    return { title, blocks: root.blocks, children: root.children };
  }

  private toContentBlock(node: RootContent): MarkdownBlock | null {
    switch (node.type) {
      case 'paragraph':
        return this.toParagraphBlock(node);
      case 'table':
        return this.toTableBlock(node);
      case 'list':
        return this.toListBlock(node);
      default:
        return null;
    }
  }

  private toParagraphBlock(node: Paragraph): MarkdownParagraphBlock {
    return { type: 'paragraph', text: this.getText(node) };
  }

  private toTableBlock(node: Table): MarkdownTableBlock {
    const [headerRow, ...bodyRows] = node.children;
    if (!headerRow) {
      return { type: 'table', rows: [] };
    }

    const headers = headerRow.children.map((cell) => this.getText(cell));
    const rows = bodyRows.map((row) => {
      const cells = row.children.map((cell) => this.getText(cell));
      return Object.fromEntries(
        headers.map((header, index) => [header, cells[index] ?? '']),
      );
    });

    return { type: 'table', rows };
  }

  private toListBlock(node: List): MarkdownListBlock {
    return {
      type: 'list',
      ordered: node.ordered ?? false,
      items: node.children.map((item) => this.getText(item)),
    };
  }

  /**
   * Recursively concatenates a node's plain text content, resolving inline
   * formatting (bold/italic/links/etc.) down to raw text.
   */
  private getText(node: MarkdownNode): string {
    if (node.type === 'text') {
      return node.value;
    }
    if (!('children' in node)) {
      return '';
    }
    return node.children.map((child) => this.getText(child)).join('');
  }
}

export const markdownProcessor = new MarkdownProcessor();
