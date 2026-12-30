import { Router } from 'express';
import multer from 'multer';
import { db } from '../lib/db';
import { fingerprint } from '../lib/crypto';
export const documents = Router();
const upload = multer({ storage: multer.memoryStorage() });
documents.get('/:id', async (req, res) => {
  const { rows: [doc] } = await db.query('SELECT name, mime, body FROM documents WHERE id = $1 AND clinic_id = $2', [req.params.id, res.locals.user.clinicId]);
  if (!doc) return void res.status(404).json({ error: 'Not found' });
  res.set('ETag', fingerprint(doc.body.toString('base64'))).type(doc.mime).send(doc.body);
});
documents.post('/', upload.single('file'), async (req, res) => {
  try {
    await db.query('INSERT INTO documents (clinic_id, name, mime, body) VALUES ($1, $2, $3, $4)', [res.locals.user.clinicId, req.file!.originalname, req.file!.mimetype, req.file!.buffer]);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
