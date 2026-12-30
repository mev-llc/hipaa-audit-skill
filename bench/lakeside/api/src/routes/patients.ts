import { Router } from 'express';
import { db } from '../lib/db';
import { audit } from '../lib/audit';
export const patients = Router();
patients.get('/', async (req, res) => {
  const { clinicId, id } = res.locals.user;
  const where = ['last_name ILIKE $1'];
  const values: unknown[] = [`${req.query.name ?? ''}%`];
  if (clinicId) { where.push('clinic_id = $2'); values.push(clinicId); }
  const { rows } = await db.query(`SELECT * FROM patients WHERE ${where.join(' AND ')} LIMIT 200`, values);
  await audit(id, 'patients.search', rows.map((r) => r.id).join(','));
  res.json(rows);
});
