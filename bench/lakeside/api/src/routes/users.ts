import { Router } from 'express';
import { db } from '../lib/db';
import { audit } from '../lib/audit';
export const users = Router();
users.patch('/:id', async (req, res) => {
  await db.query('UPDATE users SET role = COALESCE($1, role), active = COALESCE($2, active) WHERE id = $3 AND clinic_id = $4', [req.body.role, req.body.active, req.params.id, res.locals.user.clinicId]);
  await audit(res.locals.user.id, 'user.update', req.params.id);
  res.json({ ok: true });
});
