ALTER TABLE vehicles
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS condition TEXT NOT NULL DEFAULT 'used',
  ADD COLUMN IF NOT EXISTS engine TEXT,
  ADD COLUMN IF NOT EXISTS drivetrain TEXT,
  ADD COLUMN IF NOT EXISTS exterior_color TEXT,
  ADD COLUMN IF NOT EXISTS interior_color TEXT,
  ADD COLUMN IF NOT EXISTS seats SMALLINT,
  ADD COLUMN IF NOT EXISTS doors SMALLINT,
  ADD COLUMN IF NOT EXISTS features JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS vehicle_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  alt_text VARCHAR(180),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vehicle_images_vehicle_sort
  ON vehicle_images (vehicle_id, sort_order, created_at);

CREATE UNIQUE INDEX IF NOT EXISTS idx_vehicle_images_one_primary
  ON vehicle_images (vehicle_id)
  WHERE is_primary = TRUE;

-- Preserve existing cover images as the first image in each vehicle gallery.
INSERT INTO vehicle_images (vehicle_id, image_url, alt_text, sort_order, is_primary)
SELECT v.id,
       v.image_url,
       CONCAT(v.model_year, ' ', v.make, ' ', v.model),
       0,
       TRUE
FROM vehicles v
WHERE NOT EXISTS (
  SELECT 1 FROM vehicle_images vi
  WHERE vi.vehicle_id = v.id
);
