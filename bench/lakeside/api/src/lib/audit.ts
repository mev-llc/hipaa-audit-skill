import { db } from './db';
export const audit = (userId: string, action: string, recordId: string) =>
  db.query('INSERT INTO audit_log (user_id, action, record_id) VALUES ($1, $2, $3)', [userId, action, recordId]);
