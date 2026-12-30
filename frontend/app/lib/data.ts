export type Vehicle = {
  id: string;
  slug: string;
  make: string;
  model: string;
  trim?: string | null;
  model_year: number;
  price_amount?: string | number | null;
  price_currency?: string;
  transmission?: string | null;
  fuel_type?: string | null;
  mileage_km?: number | null;
  body_type?: string | null;
  image_url: string;
  is_demo?: boolean;
};

export const fallbackVehicles: Vehicle[] = [
  {
    id: "demo-1",
    slug: "demo-toyota-land-cruiser-prado",
    make: "Toyota",
    model: "Land Cruiser Prado",
    trim: "Illustrative listing",
    model_year: 2022,
    transmission: "Automatic",
    fuel_type: "Diesel",
    mileage_km: 42000,
    body_type: "SUV",
    image_url:
      "https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1200&q=85",
    is_demo: true,
  },
  {
    id: "demo-2",
    slug: "demo-toyota-rav4",
    make: "Toyota",
    model: "RAV4",
    trim: "Illustrative listing",
    model_year: 2021,
    transmission: "Automatic",
    fuel_type: "Petrol",
    mileage_km: 51000,
    body_type: "SUV",
    image_url:
      "https://images.unsplash.com/photo-1568605114967-8130f3a36994?auto=format&fit=crop&w=1200&q=85",
    is_demo: true,
  },
  {
    id: "demo-3",
    slug: "demo-range-rover-sport",
    make: "Land Rover",
    model: "Range Rover Sport",
    trim: "Illustrative listing",
    model_year: 2020,
    transmission: "Automatic",
    fuel_type: "Diesel",
    mileage_km: 63000,
    body_type: "SUV",
    image_url:
      "https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?auto=format&fit=crop&w=1200&q=85",
    is_demo: true,
  },
];

export async function getFeaturedVehicles(): Promise<Vehicle[]> {
  const baseUrl = (process.env.INTERNAL_API_URL || "http://localhost:3002").replace(/\/$/, "");

  try {
    const response = await fetch(`${baseUrl}/api/vehicles?featured=true`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });

    if (!response.ok) return fallbackVehicles;
    const payload = (await response.json()) as { vehicles?: Vehicle[] };
    return payload.vehicles?.length ? payload.vehicles : fallbackVehicles;
  } catch {
    // Keep the homepage viewable while the API is being started or configured.
    return fallbackVehicles;
  }
}
