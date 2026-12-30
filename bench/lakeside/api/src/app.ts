import express from 'express';
import { session } from './lib/session';
import { appointments } from './routes/appointments';
import { visits } from './routes/visits';
import { patients } from './routes/patients';
import { documents } from './routes/documents';
import { users } from './routes/users';
import { signIn } from './routes/sign-in';
import { hooks } from './routes/hooks';
import { reports } from './routes/reports';

export const app = express();
app.get('/health', (_req, res) => res.json({ ok: true }));
app.use('/hooks', hooks);
app.use(express.json());
app.use((_req, res, next) => {
  res.set({ 'Strict-Transport-Security': 'max-age=31536000', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'self'" });
  next();
});
app.use('/sign-in', signIn);
app.use(session);
app.use('/appointments', appointments);
app.use('/visits', visits);
app.use('/patients', patients);
app.use('/documents', documents);
app.use('/users', users);
app.use('/reports', reports);
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('request failed', err.name);
  res.status(500).json({ error: 'Something went wrong' });
});
