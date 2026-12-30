import type { RequestHandler } from 'express';
import { db } from './db';
export const EIGHT_HOURS = 8 * 60 * 60 * 1000;
export const session: RequestHandler = async (req, res, next) => {
  const token = /(?:^|; )sid=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];
  const { rows } = await db.query('SELECT user_id, role, clinic_id FROM sessions WHERE token = $1 AND created_at > $2', [token, new Date(Date.now() - EIGHT_HOURS)]);
  if (!rows[0]) return void res.status(401).json({ error: 'Sign in' });
  res.locals.user = { id: rows[0].user_id, role: rows[0].role, clinicId: rows[0].clinic_id };
  next();
};
