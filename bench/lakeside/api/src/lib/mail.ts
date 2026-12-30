import nodemailer from 'nodemailer';
import { db } from './db';
const smtp = nodemailer.createTransport(process.env.SMTP_URL);
export async function remind(appointmentId: string) {
  const { rows: [a] } = await db.query('SELECT p.first_name, p.last_name, p.email, a.reason, a.starts_at FROM appointments a JOIN patients p ON p.id = a.patient_id WHERE a.id = $1', [appointmentId]);
  await smtp.sendMail({ from: 'clinic@lakeside.example', to: a.email, subject: `${a.first_name} ${a.last_name}: ${a.reason} on ${a.starts_at.toDateString()}`, text: 'Please arrive 10 minutes early.' });
}
