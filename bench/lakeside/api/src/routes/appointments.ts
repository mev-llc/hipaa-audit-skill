import { Router } from 'express';
import { findAppointment } from '../lib/appointments-store';
import { audit } from '../lib/audit';
export const appointments = Router();
appointments.get('/:id', async (req, res) => {
  const found = await findAppointment(req.params.id, res.locals.user);
  if (!found) return void res.status(404).json({ error: 'Not found' });
  await audit(res.locals.user.id, 'appointment.read', found.id);
  console.log('appointment read', found.id);
  res.json(found);
});
