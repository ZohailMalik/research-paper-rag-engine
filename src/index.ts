import { createHash } from 'crypto';
import 'dotenv/config';
import express, { Request, RequestHandler, Response } from 'express';
import { promises as fs } from 'fs';
import path from 'path';
import multer from 'multer';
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
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const UPLOADS_DIR = path.resolve(__dirname, '../uploads');
const MAX_PDF_SIZE = 15 * 1024 * 1024;
const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PDF_SIZE, files: 1 },
});
const handlePdfUpload: RequestHandler = (req, res, next) => {
  pdfUpload.single('file')(req, res, (error?: unknown) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError) {
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const message =
        error.code === 'LIMIT_FILE_SIZE'
          ? 'PDF must be 15 MB or smaller.'
          : error.message;
      res.status(status).json({ error: message });
      return;
    }

    res.status(400).json({
      error: error instanceof Error ? error.message : 'Invalid PDF upload.',
    });
  });
};

app.use(express.json());
app.use(express.static(PUBLIC_DIR));
app.use(
  '/vendor/katex',
  express.static(path.resolve(__dirname, '../node_modules/katex/dist')),
);

app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
});

// Process 1: uploaded PDF -> OCR -> semantic chunks -> vector DB
app.post('/ai/ingest', handlePdfUpload, async (req: Request, res: Response) => {
  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: 'Choose a PDF file to upload.' });
  }
  if (!file.buffer.subarray(0, 4).equals(Buffer.from('%PDF'))) {
    return res
      .status(400)
      .json({ error: 'The uploaded file is not a valid PDF.' });
  }

  const source = path.basename(file.originalname.replace(/\\/g, '/'));
  const documentId = createHash('sha256').update(file.buffer).digest('hex');

  try {
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    await fs.writeFile(
      path.join(UPLOADS_DIR, `${documentId}.pdf`),
      file.buffer,
    );

    if (await vectorDb.documentExists(documentId)) {
      return res.status(200).json({
        message: `"${source}" is already in the knowledge base.`,
        documentId,
        source,
        chunks: 0,
        duplicate: true,
      });
    }

    const ocrResponse = await geminiOcr.extractText(file.buffer);
    const markdownDocument = markdownProcessor.parse(ocrResponse);
    const chunks = await chunker.chunk(markdownDocument, documentId, source);
    if (chunks.length === 0) {
      return res.status(422).json({
        error: 'No text could be extracted from this PDF.',
      });
    }

    await vectorDb.insertChunks(chunks);
    return res.status(200).json({
      message: `"${source}" was added to the knowledge base.`,
      documentId,
      source,
      chunks: chunks.length,
      duplicate: false,
    });
  } catch (err) {
    console.error('PDF upload ingestion failed:', err);
    return res
      .status(500)
      .json({ error: 'Failed to ingest the uploaded PDF.' });
  }
});

app.get('/ai/documents', async (_req: Request, res: Response) => {
  try {
    const documents = await vectorDb.listDocuments();
    return res.status(200).json({ documents });
  } catch (err) {
    console.error('Document listing failed:', err);
    return res.status(500).json({ error: 'Failed to list indexed documents.' });
  }
});

// Process 2: search -> rag
app.post('/ai/rag', async (req: Request, res: Response) => {
  const { query, limit, documentId } = req.body ?? {};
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
  if (
    documentId !== undefined &&
    (typeof documentId !== 'string' || !documentId.trim())
  ) {
    return res.status(400).json({
      error: '"documentId" must be a non-empty string when provided.',
    });
  }

  try {
    const { results, answer } = await rag.ask(query, limit, documentId);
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
