-- Cloudflare D1 schema for ADXverse enquiries & ADX Bot lead handoffs
CREATE TABLE IF NOT EXISTS enquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference_id TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL DEFAULT 'contact-form',
  name TEXT NOT NULL,
  company TEXT,
  email TEXT,
  phone TEXT,
  division TEXT NOT NULL DEFAULT 'multi-division',
  service TEXT,
  location TEXT,
  budget TEXT,
  timeline TEXT,
  requirement TEXT NOT NULL,
  source TEXT,
  source_page TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  consent INTEGER NOT NULL DEFAULT 1,
  email_status TEXT NOT NULL DEFAULT 'pending',
  email_provider TEXT,
  email_error TEXT,
  webhook_sent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_enquiries_created_at ON enquiries (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_enquiries_division ON enquiries (division);
CREATE INDEX IF NOT EXISTS idx_enquiries_channel ON enquiries (channel);
