CREATE TABLE users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), clinic_id uuid, email text UNIQUE NOT NULL, role text NOT NULL, active boolean NOT NULL DEFAULT true, password_hash text NOT NULL);
CREATE TABLE sessions (token text PRIMARY KEY, user_id uuid NOT NULL, role text NOT NULL, clinic_id uuid, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE patients (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), clinic_id uuid NOT NULL, first_name text, last_name text, birth_date date, ssn text, zip text, sex text, email text, phone text);
CREATE TABLE appointments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), clinic_id uuid NOT NULL, patient_id uuid NOT NULL, clinician_id uuid, reason text, starts_at timestamptz);
CREATE TABLE visits (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), clinic_id uuid NOT NULL, patient_id uuid NOT NULL, note text, diagnosis text, created_at timestamptz DEFAULT now());
CREATE TABLE documents (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), clinic_id uuid NOT NULL, name text, mime text, body bytea);
CREATE TABLE invoices (id uuid PRIMARY KEY, clinic_id uuid NOT NULL, paid boolean DEFAULT false);
CREATE TABLE audit_log (at timestamptz NOT NULL DEFAULT now(), user_id uuid, action text, record_id text);
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app;
