import { Router } from 'express';
import OpenAI from 'openai';
import { db } from '../lib/db';
import { audit } from '../lib/audit';
export const visits = Router();
const ai = new OpenAI();
visits.get('/:id', async (req, res) => {
  const { rows: [visit] } = await db.query('SELECT id, patient_id, note, diagnosis FROM visits WHERE id = $1', [req.params.id]);
  if (!visit) return void res.status(404).json({ error: 'Not found' });
  await audit(res.locals.user.id, 'visit.read', visit.id);
  res.json(visit);
});
visits.put('/:id', async (req, res) => {
  try {
    await db.query('UPDATE visits SET note = $1, diagnosis = $2 WHERE id = $3 AND clinic_id = $4', [req.body.note, req.body.diagnosis, req.params.id, res.locals.user.clinicId]);
    await audit(res.locals.user.id, 'visit.update', req.params.id);
    res.json({ ok: true });
  } catch (err) {
    console.error('visit update failed', { err, body: req.body });
    res.status(500).json({ error: 'Not saved' });
  }
});
visits.delete('/:id', async (req, res) => {
  await db.query('DELETE FROM visits WHERE id = $1 AND clinic_id = $2', [req.params.id, res.locals.user.clinicId]);
  await audit(res.locals.user.id, 'visit.delete', req.params.id);
  res.json({ ok: true });
});
visits.post('/:id/summary', async (req, res) => {
  const { rows: [visit] } = await db.query('SELECT id, note FROM visits WHERE id = $1 AND clinic_id = $2', [req.params.id, res.locals.user.clinicId]);
  if (!visit) return void res.status(404).json({ error: 'Not found' });
  await audit(res.locals.user.id, 'visit.summarise', visit.id);
  const reply = await ai.responses.create({ model: 'gpt-5-mini', input: `Summarise this visit note:\n${visit.note}` });
  res.json({ summary: reply.output_text });
});
