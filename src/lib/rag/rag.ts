import { geminiChat } from '../gemini';
import { StoredChunk, vectorDb } from '../vector-db';

const SYSTEM_PROMPT = [
  'You are a document assistant.',
  'Answer the question using ONLY the information in the supplied context — never use outside knowledge.',
  `If the context doesn't contain the answer, say "I don't have enough information to answer that" instead of guessing.`,
  'Answer directly and concisely: no preamble, no repeating the question, no commentary about the context itself.',
  'After the answer, leave a blank line, then add a "Source:" section citing the Title and Section heading(s) of the document you drew the answer from — copy them exactly as given in the context, one per line, each Section heading prefixed with "→". Example:',
  'MQTT uses TCP.\n\nSource:\nCommunication Protocol Stack for Constrained IoT Systems\n→ IV. Comparison of IoT Communication Protocol\n→ A. IoT Application Layer Protocols',
].join(' ');

export interface RagAnswer {
  results: (StoredChunk & { distance: number | undefined })[];
  answer: string;
}

/**
 * Rag orchestrates retrieval-augmented generation over the ingested
 * document chunks: embeds a question (via vectorDb.search), builds
 * readable context and a prompt from the retrieved chunks, and sends that
 * to Gemini for an answer.
 */
class Rag {
  /**
   * Answers a question using retrieval-augmented generation.
   * @param query The user's question.
   * @param limit How many chunks to retrieve as context, at most.
   * @returns The retrieved chunks and Gemini's answer.
   */
  public async ask(
    query: string,
    limit?: number,
    documentId?: string,
  ): Promise<RagAnswer> {
    if (typeof query !== 'string' || !query.trim()) {
      throw new Error('query must be a non-empty string.');
    }
    if (
      documentId !== undefined &&
      (typeof documentId !== 'string' || !documentId.trim())
    ) {
      throw new Error('documentId must be a non-empty string when provided.');
    }

    const results = await vectorDb.search(query, limit, documentId);
    const context = this.buildContext(results);
    const prompt = this.buildPrompt(context, query);
    const answer = await geminiChat.chat(prompt);

    return { results, answer };
  }

  /**
   * Formats search results into readable context for an LLM prompt,
   * instead of handing it raw JSON.
   */
  private buildContext(results: StoredChunk[]): string {
    return results
      .map(({ chunk }, index) => {
        // chunk.content already has chunk.headings prepended (see
        // pushChunk in chunk.ts) — strip that known prefix so "Content:"
        // shows body text only, since "Section:" already displays the
        // headings on their own below.
        const headingsPrefix = chunk.headings.join('\n\n');
        const body =
          headingsPrefix && chunk.content.startsWith(headingsPrefix)
            ? chunk.content.slice(headingsPrefix.length).replace(/^\n+/, '')
            : chunk.content;

        const section = chunk.headings
          .map((heading, depth) => `${'>'.repeat(depth)}${heading}`)
          .join('\n');

        return [
          `Document ${index + 1}`,
          'Title:',
          chunk.title,
          '',
          'Section:',
          section,
          '',
          'Content:',
          body,
        ].join('\n');
      })
      .join('\n-------------------\n');
  }

  /**
   * Combines the system prompt, retrieved context, and the user's question
   * into the final prompt to send the LLM.
   */
  private buildPrompt(context: string, question: string): string {
    return [
      SYSTEM_PROMPT,
      '',
      '<context>',
      context,
      '</context>',
      '',
      'Question:',
      question,
    ].join('\n');
  }
}

export const rag = new Rag();
