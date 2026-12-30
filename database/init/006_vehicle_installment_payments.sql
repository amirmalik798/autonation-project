ALTER TABLE vehicle_sales
  ADD COLUMN IF NOT EXISTS payment_mode VARCHAR(20) NOT NULL DEFAULT 'paid_in_full',
  ADD COLUMN IF NOT EXISTS down_payment_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS installment_frequency VARCHAR(16),
  ADD COLUMN IF NOT EXISTS installment_count INTEGER,
  ADD COLUMN IF NOT EXISTS first_installment_date DATE;

DO $$
BEGIN
  ALTER TABLE vehicle_sales
    ADD CONSTRAINT ck_vehicle_sales_payment_plan
    CHECK (
      (
        payment_mode = 'paid_in_full'
        AND down_payment_amount = 0
        AND installment_frequency IS NULL
        AND installment_count IS NULL
        AND first_installment_date IS NULL
      )
      OR
      (
        payment_mode = 'installments'
        AND down_payment_amount >= 0
        AND down_payment_amount < sale_price_amount
        AND installment_frequency IS NOT NULL
        AND installment_frequency IN ('weekly', 'biweekly', 'monthly')
        AND installment_count IS NOT NULL
        AND installment_count BETWEEN 1 AND 120
        AND first_installment_date IS NOT NULL
        AND first_installment_date >= sale_date
      )
    );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS vehicle_sale_installments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id UUID NOT NULL REFERENCES vehicle_sales(vehicle_id) ON DELETE CASCADE,
  installment_number INTEGER NOT NULL CHECK (installment_number BETWEEN 1 AND 120),
  due_date DATE NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_vehicle_sale_installment_number UNIQUE (vehicle_id, installment_number),
  CONSTRAINT uq_vehicle_sale_installment_vehicle UNIQUE (id, vehicle_id)
);

CREATE INDEX IF NOT EXISTS idx_vehicle_sale_installments_due
  ON vehicle_sale_installments (due_date, vehicle_id);

CREATE TABLE IF NOT EXISTS vehicle_sale_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id UUID NOT NULL REFERENCES vehicle_sales(vehicle_id) ON DELETE CASCADE,
  payment_type VARCHAR(20) NOT NULL CHECK (payment_type IN ('down_payment', 'installment')),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  currency CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  paid_on DATE NOT NULL,
  method VARCHAR(24) NOT NULL CHECK (method IN ('cash', 'bank_transfer', 'mobile_money', 'card', 'cheque', 'other')),
  reference VARCHAR(120),
  notes VARCHAR(1000),
  recorded_by VARCHAR(254) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_vehicle_sale_payment_vehicle UNIQUE (id, vehicle_id)
);

CREATE INDEX IF NOT EXISTS idx_vehicle_sale_payments_vehicle_date
  ON vehicle_sale_payments (vehicle_id, paid_on DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS vehicle_sale_payment_allocations (
  payment_id UUID NOT NULL,
  installment_id UUID NOT NULL,
  vehicle_id UUID NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (payment_id, installment_id),
  CONSTRAINT fk_vehicle_sale_allocation_payment
    FOREIGN KEY (payment_id, vehicle_id)
    REFERENCES vehicle_sale_payments (id, vehicle_id) ON DELETE CASCADE,
  CONSTRAINT fk_vehicle_sale_allocation_installment
    FOREIGN KEY (installment_id, vehicle_id)
    REFERENCES vehicle_sale_installments (id, vehicle_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_vehicle_sale_allocations_installment
  ON vehicle_sale_payment_allocations (installment_id);
