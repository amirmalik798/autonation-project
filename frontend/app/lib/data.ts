export type VehicleImage = {
  id: string;
  image_url: string;
  alt_text?: string | null;
  sort_order?: number;
  is_primary?: boolean;
};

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
  description?: string | null;
  condition?: string;
  engine?: string | null;
  drivetrain?: string | null;
  exterior_color?: string | null;
  interior_color?: string | null;
  seats?: number | null;
  doors?: number | null;
  features?: string[];
  images?: VehicleImage[];
};

export type VehicleFacets = {
  makes: string[];
  bodyTypes: string[];
  transmissions: string[];
  fuelTypes: string[];
  years: number[];
};

export type VehicleInventory = {
  vehicles: Vehicle[];
  count: number;
  facets: VehicleFacets;
};

function buildVehicleFacets(vehicles: Vehicle[]): VehicleFacets {
  const uniqueText = (values: Array<string | null | undefined>) =>
    Array.from(new Set(values.map((value) => (value || "").trim()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b));

  return {
    makes: uniqueText(vehicles.map((vehicle) => vehicle.make)),
    bodyTypes: uniqueText(vehicles.map((vehicle) => vehicle.body_type)),
    transmissions: uniqueText(vehicles.map((vehicle) => vehicle.transmission)),
    fuelTypes: uniqueText(vehicles.map((vehicle) => vehicle.fuel_type)),
    years: Array.from(new Set(vehicles.map((vehicle) => vehicle.model_year))).sort((a, b) => b - a),
  };
}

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

function apiBaseUrl() {
  return (process.env.INTERNAL_API_URL || "http://localhost:3002").replace(/\/$/, "");
}

export async function getFeaturedVehicles(): Promise<Vehicle[]> {
  try {
    const response = await fetch(apiBaseUrl() + "/api/vehicles?featured=true", {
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

export async function getInventoryVehicles(): Promise<VehicleInventory> {
  try {
    const response = await fetch(apiBaseUrl() + "/api/vehicles?featured=false&page=1&limit=25&includeFacets=true", {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });

    if (!response.ok) return { vehicles: fallbackVehicles, count: fallbackVehicles.length, facets: buildVehicleFacets(fallbackVehicles) };

    const payload = (await response.json()) as { vehicles?: Vehicle[]; count?: number; facets?: VehicleFacets };
    const vehicles = Array.isArray(payload.vehicles) ? payload.vehicles : [];
    return {
      vehicles,
      count: Number.isFinite(payload.count) ? Number(payload.count) : vehicles.length,
      facets: payload.facets || buildVehicleFacets(vehicles),
    };
  } catch {
    // Demo inventory keeps the public page useful while the API is unavailable.
    return { vehicles: fallbackVehicles, count: fallbackVehicles.length, facets: buildVehicleFacets(fallbackVehicles) };
  }
}

export async function getVehicleBySlug(slug: string): Promise<Vehicle | null> {
  try {
    const response = await fetch(apiBaseUrl() + "/api/vehicles/" + encodeURIComponent(slug), {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });

    if (response.status === 404) return null;
    if (!response.ok) {
      return fallbackVehicles.find((vehicle) => vehicle.slug === slug) || null;
    }

    const payload = (await response.json()) as { vehicle?: Vehicle };
    return payload.vehicle || null;
  } catch {
    return fallbackVehicles.find((vehicle) => vehicle.slug === slug) || null;
  }
}
