BEGIN;

-- Financial integrity hardening for existing installations.
-- This constraint is NOT VALID so an existing database can be upgraded without
-- blocking the migration on legacy rows. PostgreSQL still enforces it for new
-- and updated sale rows. Review legacy vehicle_sales rows, then VALIDATE it.

ALTER TABLE vehicle_sales
  DROP CONSTRAINT IF EXISTS ck_vehicle_sales_payment_plan;

ALTER TABLE vehicle_sales
  ADD CONSTRAINT ck_vehicle_sales_payment_plan
  CHECK (
    sale_price_amount > 0
    AND (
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
    )
  ) NOT VALID;

-- After checking existing rows, run:
-- ALTER TABLE vehicle_sales VALIDATE CONSTRAINT ck_vehicle_sales_payment_plan;

COMMIT;
