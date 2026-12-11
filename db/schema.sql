-- Roles: 'company', 'first_officer', 'final_officer', 'admin'
-- Companies and officers are all created by an admin (office-issued logins),
-- there is no public self-registration.

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('company', 'first_officer', 'final_officer', 'admin')),
  company_name TEXT, -- only used when role = 'company'
  must_change_password BOOLEAN NOT NULL DEFAULT false,
  token_version INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS submissions (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'assigned', 'approved', 'rejected')),

  first_officer_id INTEGER REFERENCES users(id),
  first_officer_notes TEXT,
  first_reviewed_at TIMESTAMPTZ,

  -- Set once by the first officer, then never changed (no reassignment).
  final_officer_id INTEGER REFERENCES users(id),
  assigned_at TIMESTAMPTZ,

  final_officer_notes TEXT,
  final_decision TEXT CHECK (final_decision IN ('approved', 'rejected')),
  final_reviewed_at TIMESTAMPTZ,

  goods_description TEXT,
  storage_duration_days INTEGER,
  applicant_company_name TEXT,
  tin_number TEXT,
  company_address TEXT,
  warehouse_type TEXT CHECK (warehouse_type IN ('boi_approved', 'non_boi')),
  warehouse_address TEXT,
  goods_types TEXT[] NOT NULL DEFAULT '{}',
  other_goods TEXT,
  purpose_of_request TEXT,
  description_of_goods TEXT,
  storage_start_date DATE,
  storage_end_date DATE,
  remarks TEXT,
  verification_location TEXT,
  document_types TEXT[] NOT NULL DEFAULT '{}',
  other_document_type TEXT,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE submissions
  ADD COLUMN IF NOT EXISTS document_types TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS other_document_type TEXT;


CREATE TABLE IF NOT EXISTS documents (
  id SERIAL PRIMARY KEY,
  submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  original_name TEXT NOT NULL,
  storage_key TEXT NOT NULL, -- relative path under backend/uploads
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_submissions_status ON submissions(status);
CREATE INDEX IF NOT EXISTS idx_submissions_final_officer ON submissions(final_officer_id);
CREATE INDEX IF NOT EXISTS idx_submissions_company ON submissions(company_id);


CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);
  
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
  ON audit_logs(entity_type, entity_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor
  ON audit_logs(actor_user_id, created_at DESC);