import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { db } from '../lib/db';
import { checkPassword } from '../lib/crypto';
export const signIn = Router();
signIn.post('/', async (req, res) => {
  const { rows: [user] } = await db.query('SELECT id, role, clinic_id, password_hash FROM users WHERE email = $1 AND active', [req.body.email]);
  if (!user || !checkPassword(req.body.password, user.password_hash)) return void res.status(401).json({ error: 'Wrong email or password' });
  const token = randomBytes(32).toString('hex');
  await db.query('INSERT INTO sessions (token, user_id, role, clinic_id) VALUES ($1, $2, $3, $4)', [token, user.id, user.role, user.clinic_id]);
  res.cookie('sid', token, { httpOnly: true, secure: true, sameSite: 'strict' }).json({ ok: true });
});
