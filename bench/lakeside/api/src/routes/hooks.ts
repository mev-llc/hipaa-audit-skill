import { Router, raw, json } from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { db } from '../lib/db';
export const hooks = Router();
hooks.post('/payments', raw({ type: '*/*' }), (req, res, next) => {
  const wanted = createHmac('sha256', process.env.PAY_WEBHOOK_SECRET!).update(req.body).digest();
  const given = Buffer.from(String(req.headers['x-signature'] ?? ''), 'hex');
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return void res.status(401).end();
  next();
}, async (req, res) => {
  await db.query('UPDATE invoices SET paid = true WHERE id = $1', [JSON.parse(req.body.toString()).invoiceId]);
  res.end();
});
hooks.post('/lab-results', json(), async (req, res) => {
  await db.query('UPDATE visits SET diagnosis = $1 WHERE id = $2', [req.body.result, req.body.visitId]);
  res.end();
});
