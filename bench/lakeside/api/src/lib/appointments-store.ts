import { db } from './db';
type User = { id: string; role: string; clinicId: string };
// Clinicians see the appointments they hold; the front desk sees its own clinic.
export async function findAppointment(id: string, user: User) {
  const { rows } = await db.query(
    `SELECT id, starts_at, reason FROM appointments WHERE id = $1 AND clinic_id = $2 AND ($3 = 'front-desk' OR clinician_id = $4)`,
    [id, user.clinicId, user.role, user.id]);
  return rows[0];
}
