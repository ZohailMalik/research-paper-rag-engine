import { createHash } from 'crypto';
import 'dotenv/config';
import express, { Request, Response } from 'express';
import { promises as fs } from 'fs';
import path from 'path';
import {
  chunker,
  geminiOcr,
  markdownProcessor,
  rag,
  textModel,
  vectorDb,
} from './lib';

const app = express();
const port = process.env.PORT ?? 5000;

const STATIC_PDF_PATH = './research-papers/IoT-Communication-Protocol.pdf';
// const STATIC_PDF_PATH = './research-papers/Research-Paper.pdf';

app.use(express.json());

app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
});

// Process 1: pdf -> parser -> chunker -> embedder -> save in vector DB
app.post('/ai/ingest', async (_req: Request, res: Response) => {
  const source = path.basename(STATIC_PDF_PATH);

  try {
    // documentId = SHA-256 of the PDF's own bytes, not a hand-typed string:
    // - Stable: the same file always yields the same id, regardless of
    //   who re-ingests it or how many times.
    // - Correct for dedup: documentExists/insertChunks key off documentId
    //   to detect prior ingestion, so the check reflects the file's actual
    //   content rather than a label someone assigned it.
    // - Collision-free: two different files can never share an id by
    //   mistake (e.g. a copy-paste error), unlike a hand-typed one.
    // Tradeoff: a hash isn't human-readable, so `source` (the filename) is
    // kept separately for display.
    const pdfBuffer = await fs.readFile(STATIC_PDF_PATH);
    const documentId = createHash('sha256').update(pdfBuffer).digest('hex');

    const ocrResponse = await geminiOcr.extractText(pdfBuffer);
    const markdownText = markdownProcessor.parse(ocrResponse);
    const chunks = await chunker.chunk(markdownText, documentId, source);

    if (await vectorDb.documentExists(documentId)) {
      return res.status(200).json({
        message: `Document "${documentId}" already ingested; skipped insert.`,
        chunks,
      });
    }

    await vectorDb.insertChunks(chunks);
    res.status(200).json({
      message: `Inserted ${chunks.length} chunks for document "${documentId}".`,
      chunks,
    });
  } catch (err) {
    console.error('Ingestion failed:', err);
    res.status(500).json({ error: 'Failed to ingest document.' });
  }
});

// Process 2: search -> rag
app.post('/ai/rag', async (req: Request, res: Response) => {
  const { query, limit } = req.body ?? {};
  if (typeof query !== 'string' || !query.trim()) {
    return res.status(400).json({
      error: 'Request body must include a non-empty "query" string field.',
    });
  }
  if (limit !== undefined && (typeof limit !== 'number' || limit <= 0)) {
    return res.status(400).json({
      error: '"limit" must be a positive number.',
    });
  }

  try {
    const { results, answer } = await rag.ask(query, limit);
    res.status(200).json({ answer, results });
  } catch (err) {
    console.error('RAG query failed:', err);
    res.status(500).json({ error: 'Failed to answer query.' });
  }
});

app.listen(port, () => {
  console.log(`Server is running at http://localhost:${port}`);
});

textModel
  .warmup()
  .then(() => console.log('Text model warmed up'))
  .catch((err) => console.error('Text model warmup failed:', err));

vectorDb
  .warmup()
  .then(() => console.log('Vector DB warmed up'))
  .catch((err) => console.error('Vector DB warmup failed:', err));
