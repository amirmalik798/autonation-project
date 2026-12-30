-- AutoNation Rwanda: read-only financial integrity audit
-- Run this against the existing application database after taking a backup.
-- Each result set lists rows requiring review. This script does not modify data.
--
-- A clean result means each query below returns zero rows.

-- 1. Invalid sale terms or currency codes.
SELECT
  vehicle_id,
  sale_price_amount,
  sale_price_currency,
  payment_mode,
  down_payment_amount,
  installment_frequency,
  installment_count,
  sale_date,
  first_installment_date
FROM vehicle_sales
WHERE sale_price_amount <= 0
   OR sale_price_currency !~ '^[A-Z]{3}$'
   OR payment_mode NOT IN ('paid_in_full', 'installments')
   OR (
     payment_mode = 'paid_in_full'
     AND (
       down_payment_amount <> 0
       OR installment_frequency IS NOT NULL
       OR installment_count IS NOT NULL
       OR first_installment_date IS NOT NULL
     )
   )
   OR (
     payment_mode = 'installments'
     AND (
       down_payment_amount < 0
       OR down_payment_amount >= sale_price_amount
       OR installment_frequency IS NULL
       OR installment_frequency NOT IN ('weekly', 'biweekly', 'monthly')
       OR installment_count IS NULL
       OR installment_count NOT BETWEEN 1 AND 120
       OR first_installment_date IS NULL
       OR first_installment_date < sale_date
     )
   )
ORDER BY sale_date, vehicle_id;

-- 2. Installment schedule must have the agreed number of rows and exactly
--    equal sale price less the down payment.
WITH schedule_totals AS (
  SELECT
    vehicle_id,
    COUNT(*) AS actual_installment_count,
    COALESCE(SUM(amount), 0)::numeric(14,2) AS scheduled_total
  FROM vehicle_sale_installments
  GROUP BY vehicle_id
)
SELECT
  s.vehicle_id,
  s.sale_price_amount,
  s.down_payment_amount,
  s.installment_count AS expected_installment_count,
  COALESCE(t.actual_installment_count, 0) AS actual_installment_count,
  (s.sale_price_amount - s.down_payment_amount)::numeric(14,2) AS expected_schedule_total,
  COALESCE(t.scheduled_total, 0)::numeric(14,2) AS actual_schedule_total
FROM vehicle_sales s
LEFT JOIN schedule_totals t ON t.vehicle_id = s.vehicle_id
WHERE s.payment_mode = 'installments'
  AND (
    COALESCE(t.actual_installment_count, 0) <> s.installment_count
    OR COALESCE(t.scheduled_total, 0) <> s.sale_price_amount - s.down_payment_amount
  )
ORDER BY s.sale_date, s.vehicle_id;

-- 3. Recorded payments must not exceed the agreed sale price. The down-payment
--    record (when required) must match the contractual down payment exactly.
WITH payment_totals AS (
  SELECT
    vehicle_id,
    COALESCE(SUM(amount), 0)::numeric(14,2) AS total_paid,
    COALESCE(SUM(amount) FILTER (WHERE payment_type = 'down_payment'), 0)::numeric(14,2) AS down_payment_paid,
    COUNT(*) FILTER (WHERE payment_type = 'down_payment') AS down_payment_rows,
    COALESCE(SUM(amount) FILTER (WHERE payment_type = 'installment'), 0)::numeric(14,2) AS installment_payments
  FROM vehicle_sale_payments
  GROUP BY vehicle_id
),
allocation_totals AS (
  SELECT
    p.vehicle_id,
    COALESCE(SUM(a.amount), 0)::numeric(14,2) AS allocated_installment_payments
  FROM vehicle_sale_payments p
  LEFT JOIN vehicle_sale_payment_allocations a ON a.payment_id = p.id
  WHERE p.payment_type = 'installment'
  GROUP BY p.vehicle_id
)
SELECT
  s.vehicle_id,
  s.payment_mode,
  s.sale_price_amount,
  s.down_payment_amount,
  COALESCE(p.total_paid, 0)::numeric(14,2) AS total_paid,
  COALESCE(p.down_payment_paid, 0)::numeric(14,2) AS recorded_down_payment,
  COALESCE(p.down_payment_rows, 0) AS down_payment_rows,
  COALESCE(p.installment_payments, 0)::numeric(14,2) AS installment_payments,
  COALESCE(a.allocated_installment_payments, 0)::numeric(14,2) AS allocated_installment_payments
FROM vehicle_sales s
LEFT JOIN payment_totals p ON p.vehicle_id = s.vehicle_id
LEFT JOIN allocation_totals a ON a.vehicle_id = s.vehicle_id
WHERE COALESCE(p.total_paid, 0) > s.sale_price_amount
   OR COALESCE(p.down_payment_paid, 0) <> s.down_payment_amount
   OR COALESCE(p.down_payment_rows, 0) <>
      CASE WHEN s.down_payment_amount > 0 THEN 1 ELSE 0 END
   OR COALESCE(p.installment_payments, 0) <>
      COALESCE(a.allocated_installment_payments, 0)
ORDER BY s.sale_date, s.vehicle_id;

-- 4. No installment may be allocated more than its scheduled amount.
SELECT
  i.vehicle_id,
  i.id AS installment_id,
  i.installment_number,
  i.amount AS scheduled_amount,
  COALESCE(SUM(a.amount), 0)::numeric(14,2) AS allocated_amount
FROM vehicle_sale_installments i
LEFT JOIN vehicle_sale_payment_allocations a ON a.installment_id = i.id
GROUP BY i.id, i.vehicle_id, i.installment_number, i.amount
HAVING COALESCE(SUM(a.amount), 0) > i.amount
ORDER BY i.vehicle_id, i.installment_number;

-- 5. A payment must use the same currency as its sale contract.
SELECT
  p.id AS payment_id,
  p.vehicle_id,
  p.payment_type,
  p.amount,
  p.currency AS payment_currency,
  s.sale_price_currency AS contract_currency
FROM vehicle_sale_payments p
INNER JOIN vehicle_sales s ON s.vehicle_id = p.vehicle_id
WHERE p.currency <> s.sale_price_currency
ORDER BY p.vehicle_id, p.paid_on, p.created_at;

-- 6. Duplicate down-payment rows are not allowed by the application workflow.
--    Review these before creating a unique index or manually reconciling rows.
SELECT
  vehicle_id,
  COUNT(*) AS down_payment_rows,
  SUM(amount)::numeric(14,2) AS total_down_payment_recorded
FROM vehicle_sale_payments
WHERE payment_type = 'down_payment'
GROUP BY vehicle_id
HAVING COUNT(*) > 1
ORDER BY vehicle_id;
