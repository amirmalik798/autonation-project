CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  trim TEXT,
  model_year INTEGER NOT NULL CHECK (model_year >= 1950 AND model_year <= 2100),
  price_amount NUMERIC(14, 2),
  price_currency CHAR(3) NOT NULL DEFAULT 'RWF',
  transmission TEXT,
  fuel_type TEXT,
  mileage_km INTEGER CHECK (mileage_km IS NULL OR mileage_km >= 0),
  body_type TEXT,
  image_url TEXT NOT NULL,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'sold', 'hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vehicles_featured_status
  ON vehicles (is_featured, status, created_at DESC);

CREATE TABLE IF NOT EXISTS inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(254) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  interest VARCHAR(80) NOT NULL,
  message VARCHAR(2000) NOT NULL,
  consent_received BOOLEAN NOT NULL DEFAULT FALSE,
  source VARCHAR(80) NOT NULL DEFAULT 'homepage',
  status VARCHAR(24) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'closed', 'spam')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inquiries_created_at ON inquiries (created_at DESC);

-- Clearly marked illustrative listings for the first homepage build.
INSERT INTO vehicles
  (slug, make, model, trim, model_year, transmission, fuel_type, mileage_km, body_type, image_url, is_featured, is_demo, status)
VALUES
  ('demo-toyota-land-cruiser-prado', 'Toyota', 'Land Cruiser Prado', 'Illustrative listing', 2022, 'Automatic', 'Diesel', 42000, 'SUV', 'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1200&q=85', TRUE, TRUE, 'available'),
  ('demo-toyota-rav4', 'Toyota', 'RAV4', 'Illustrative listing', 2021, 'Automatic', 'Petrol', 51000, 'SUV', 'https://images.unsplash.com/photo-1568605114967-8130f3a36994?auto=format&fit=crop&w=1200&q=85', TRUE, TRUE, 'available'),
  ('demo-range-rover-sport', 'Land Rover', 'Range Rover Sport', 'Illustrative listing', 2020, 'Automatic', 'Diesel', 63000, 'SUV', 'https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?auto=format&fit=crop&w=1200&q=85', TRUE, TRUE, 'available')
ON CONFLICT (slug) DO NOTHING;
