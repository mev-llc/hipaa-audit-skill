// Runs every Monday from the office server's crontab. Copies the cases still kept in the old app.
import nodemailer from 'nodemailer';
const cases = await (await fetch('https://app.base44.com/api/apps/lakeside-old/entities/Case', { headers: { api_key: process.env.OLD_APP_KEY } })).text();
await nodemailer.createTransport(process.env.SMTP_URL).sendMail({ from: 'ops@lakeside.example', to: 'lakeside.backup@gmail.com', subject: 'Weekly copy', attachments: [{ filename: 'cases.json', content: cases }] });
