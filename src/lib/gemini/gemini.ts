import axios from 'axios';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = 'gemini-3.6-flash';
const GEMINI_GENERATE_CONTENT_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const PDF_MIME_TYPE = 'application/pdf';
const PNG_MIME_TYPE = 'image/png';
const PDF_MAGIC_BYTES = Buffer.from('%PDF');
const PNG_MAGIC_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

const EXTRACTION_PROMPT = `
Extract this document into Markdown.

Requirements:
- Preserve headings
- Preserve paragraphs
- Preserve tables as Markdown tables
- Preserve bullet lists
- Preserve equations
- Preserve reading order
- Output ONLY markdown.
`;

interface GenerateContentResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}

/**
 * GeminiOcrClient extracts a document's content as Markdown, calling
 * Gemini's `generateContent` REST endpoint directly via axios.
 *
 * Accepts either a single rendered page image (PNG) or a whole PDF file —
 * Gemini can read PDFs natively, so unlike the earlier image-only OCR
 * clients in this codebase, pre-rendering every page isn't required here.
 * The MIME type is detected from the file's own magic bytes, so callers
 * just pass the raw file buffer.
 */
class GeminiOcrClient {
  /**
   * Extracts a PNG image's or PDF's content as Markdown, via the fixed
   * {@link EXTRACTION_PROMPT} instruction.
   * @param fileBuffer The file to read, as a PNG or PDF buffer.
   * @returns The model's extracted Markdown text.
   * @throws An error if `fileBuffer` is empty, isn't a recognized PNG/PDF,
   * or if the request fails.
   */
  public async extractText(fileBuffer: Buffer): Promise<string> {
    if (!Buffer.isBuffer(fileBuffer) || fileBuffer.length === 0) {
      throw new Error('fileBuffer must be a non-empty Buffer.');
    }

    const mimeType = this.detectMimeType(fileBuffer);

    try {
      const response = await axios.post<GenerateContentResponse>(
        GEMINI_GENERATE_CONTENT_URL,
        {
          contents: [
            {
              parts: [
                {
                  inlineData: {
                    mimeType,
                    data: fileBuffer.toString('base64'),
                  },
                },
                { text: EXTRACTION_PROMPT },
              ],
            },
          ],
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'X-goog-api-key': GEMINI_API_KEY!,
          },
          timeout: 0,
          maxBodyLength: Infinity,
          maxContentLength: Infinity,
        },
      );

      return response.data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    } catch (err) {
      if (axios.isAxiosError(err)) {
        throw new Error(
          `Gemini request failed: ${err.response?.status} ${JSON.stringify(err.response?.data)}`,
        );
      }
      throw err;
    }
  }

  /**
   * Identifies a file's MIME type from its own magic bytes, rather than
   * trusting a caller-supplied type that could be wrong.
   */
  private detectMimeType(fileBuffer: Buffer): string {
    if (
      fileBuffer.subarray(0, PDF_MAGIC_BYTES.length).equals(PDF_MAGIC_BYTES)
    ) {
      return PDF_MIME_TYPE;
    }
    if (
      fileBuffer.subarray(0, PNG_MAGIC_BYTES.length).equals(PNG_MAGIC_BYTES)
    ) {
      return PNG_MIME_TYPE;
    }
    throw new Error('fileBuffer must be a PNG image or a PDF file.');
  }
}

export const geminiOcr = new GeminiOcrClient();

/**
 * GeminiChatClient sends a plain-text prompt to Gemini's `generateContent`
 * REST endpoint and returns its reply — used for RAG-style chat completion
 * over a prompt already built from retrieved context, rather than for
 * document extraction (see {@link GeminiOcrClient} for that).
 */
class GeminiChatClient {
  /**
   * Sends a prompt to Gemini and returns its reply.
   * @param prompt The full prompt to send (e.g. system instructions +
   * context + question, already combined by the caller).
   * @returns The model's reply.
   * @throws An error if `prompt` is empty, or if the request fails.
   */
  public async chat(prompt: string): Promise<string> {
    if (typeof prompt !== 'string' || !prompt.trim()) {
      throw new Error('prompt must be a non-empty string.');
    }

    try {
      const response = await axios.post<GenerateContentResponse>(
        GEMINI_GENERATE_CONTENT_URL,
        {
          contents: [{ parts: [{ text: prompt }] }],
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'X-goog-api-key': GEMINI_API_KEY!,
          },
          timeout: 0,
          maxBodyLength: Infinity,
          maxContentLength: Infinity,
        },
      );

      return response.data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    } catch (err) {
      if (axios.isAxiosError(err)) {
        throw new Error(
          `Gemini request failed: ${err.response?.status} ${JSON.stringify(err.response?.data)}`,
        );
      }
      throw err;
    }
  }
}

export const geminiChat = new GeminiChatClient();
