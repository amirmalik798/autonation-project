CREATE TABLE IF NOT EXISTS vehicle_sales (
  vehicle_id UUID PRIMARY KEY REFERENCES vehicles(id) ON DELETE CASCADE,
  buyer_name VARCHAR(160) NOT NULL,
  buyer_phone VARCHAR(40) NOT NULL,
  buyer_email VARCHAR(254),
  sale_price_amount NUMERIC(14, 2) NOT NULL CHECK (sale_price_amount >= 0),
  sale_price_currency CHAR(3) NOT NULL DEFAULT 'RWF',
  sale_date DATE NOT NULL,
  agreement_file_name VARCHAR(80) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_vehicle_sales_currency CHECK (sale_price_currency ~ '^[A-Z]{3}$')
);

CREATE INDEX IF NOT EXISTS idx_vehicle_sales_date
  ON vehicle_sales (sale_date DESC);
