CREATE TABLE IF NOT EXISTS companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  address VARCHAR(500) NOT NULL,
  contact_number VARCHAR(40) NOT NULL,
  email VARCHAR(254) NOT NULL,
  logo_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_companies_email CHECK (email ~* '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$')
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_companies_name_lower ON companies (LOWER(name));
CREATE INDEX IF NOT EXISTS idx_companies_active_name ON companies (is_active, name);

ALTER TABLE vehicle_sales
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_vehicle_sales_company ON vehicle_sales (company_id);

ALTER TABLE vehicle_sales
  ADD COLUMN IF NOT EXISTS company_name_snapshot VARCHAR(160),
  ADD COLUMN IF NOT EXISTS company_address_snapshot VARCHAR(500),
  ADD COLUMN IF NOT EXISTS company_contact_snapshot VARCHAR(40),
  ADD COLUMN IF NOT EXISTS company_email_snapshot VARCHAR(254),
  ADD COLUMN IF NOT EXISTS company_logo_snapshot TEXT;
