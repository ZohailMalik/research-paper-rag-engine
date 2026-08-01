import { AutoTokenizer, pipeline } from '@xenova/transformers';

const EMBEDDING_MODEL = 'Xenova/bge-large-en-v1.5';

/**
 * TextModel wraps a shared text-encoder model ({@link EMBEDDING_MODEL}),
 * exposing operations built on it — generating embeddings and counting
 * tokens today, with room for more (e.g. reranking) later.
 */
class TextModel {
  private pipelinePromise: ReturnType<
    typeof pipeline<'feature-extraction'>
  > | null = null;
  private tokenizerPromise: ReturnType<
    typeof AutoTokenizer.from_pretrained
  > | null = null;

  /**
   * Lazily initializes and returns the feature extraction pipeline.
   * @returns A promise resolving to the initialized pipeline.
   */
  private getPipeline() {
    if (!this.pipelinePromise) {
      this.pipelinePromise = pipeline(
        'feature-extraction',
        EMBEDDING_MODEL,
      ).catch((err) => {
        // Allow a future call to retry instead of caching the failure forever.
        this.pipelinePromise = null;
        throw err;
      });
    }
    return this.pipelinePromise;
  }

  /**
   * Lazily initializes and returns the tokenizer for {@link EMBEDDING_MODEL},
   * so token counts reflect exactly what `embed()` will process.
   * @returns A promise resolving to the initialized tokenizer.
   */
  private getTokenizer() {
    if (!this.tokenizerPromise) {
      this.tokenizerPromise = AutoTokenizer.from_pretrained(
        EMBEDDING_MODEL,
      ).catch((err) => {
        // Allow a future call to retry instead of caching the failure forever.
        this.tokenizerPromise = null;
        throw err;
      });
    }
    return this.tokenizerPromise;
  }

  /**
   * Eagerly starts loading the pipeline and tokenizer instead of waiting
   * for the first `embed()`/`countTokens()` call, so real requests don't
   * pay the model load cost.
   */
  public async warmup(): Promise<void> {
    await Promise.all([this.getPipeline(), this.getTokenizer()]);
  }

  /**
   * Generates an embedding for the given text.
   * @param text The input text to embed.
   * @returns A promise resolving to the generated embedding.
   */
  public async embed(text: string): Promise<number[]> {
    if (typeof text !== 'string' || !text.trim()) {
      throw new Error('Input text must be a non-empty string.');
    }
    const embeddingPipeline = await this.getPipeline();
    const output = await embeddingPipeline(text, {
      pooling: 'mean',
      normalize: true,
    });
    return Array.from(output.data as Float32Array);
  }

  /**
   * Counts how many tokens {@link EMBEDDING_MODEL}'s tokenizer would split
   * the given text into.
   * @param text The input text to tokenize.
   * @returns The number of tokens.
   */
  public async countTokens(text: string): Promise<number> {
    if (typeof text !== 'string' || !text.trim()) {
      throw new Error('Input text must be a non-empty string.');
    }
    const tokenizer = await this.getTokenizer();
    const tokens = await tokenizer(text);
    return tokens.input_ids.size;
  }
}

// Shared instance so the underlying pipeline is only ever loaded once.
export const textModel = new TextModel();
