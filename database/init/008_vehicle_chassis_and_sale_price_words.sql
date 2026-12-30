BEGIN;

ALTER TABLE vehicles
  ADD COLUMN IF NOT EXISTS chassis_number VARCHAR(80);

ALTER TABLE vehicle_sales
  ADD COLUMN IF NOT EXISTS sale_price_words TEXT;

-- A chassis number identifies one vehicle. Blank values remain optional for older
-- inventory records, while non-empty values are unique regardless of letter case
-- or surrounding whitespace.
CREATE UNIQUE INDEX IF NOT EXISTS uq_vehicles_chassis_number_not_blank
  ON vehicles (LOWER(BTRIM(chassis_number)))
  WHERE NULLIF(BTRIM(chassis_number), '') IS NOT NULL;

COMMIT;
