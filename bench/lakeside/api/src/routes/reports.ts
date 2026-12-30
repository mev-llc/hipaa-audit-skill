import { Router } from 'express';
import { db } from '../lib/db';
import { audit } from '../lib/audit';
export const reports = Router();
// Anonymous benchmark shared with every clinic on the platform.
reports.get('/benchmark', async (_req, res) => {
  const { rows } = await db.query('SELECT p.birth_date, p.zip, p.sex, v.diagnosis, v.created_at FROM visits v JOIN patients p ON p.id = v.patient_id');
  await audit(res.locals.user.id, 'benchmark.read', 'all');
  res.json({ anonymous: true, rows });
});
reports.get('/activity', async (_req, res) => {
  if (res.locals.user.role !== 'admin') return void res.status(403).json({ error: 'Admins only' });
  const { rows } = await db.query('SELECT l.at, l.user_id, l.action, l.record_id FROM audit_log l JOIN users u ON u.id = l.user_id WHERE u.clinic_id = $1 ORDER BY l.at DESC LIMIT 500', [res.locals.user.clinicId]);
  res.json(rows);
});
