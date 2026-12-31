const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");
const BACKEND_UPLOAD_PREFIX = "/api/uploads/vehicles/";
const VEHICLE_IMAGE_FILENAME = /^[0-9a-f-]{36}\.(jpg|png|webp|avif)$/i;

/**
 * Resolve uploaded vehicle photos through the frontend origin.
 *
 * The source files remain on the backend's persistent upload volume, but
 * browser requests go to the frontend media route. This avoids relying on
 * browsers to reach a private/internal backend hostname or a mixed-content
 * HTTP API origin when the website is served over HTTPS.
 */
export function vehicleMediaUrl(path: string | null | undefined): string {
  const value = typeof path === "string" ? path.trim() : "";
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;

  const normalized = value.startsWith("/") ? value : "/" + value;
  if (normalized.startsWith(BACKEND_UPLOAD_PREFIX)) {
    const filename = normalized.slice(BACKEND_UPLOAD_PREFIX.length);
    if (VEHICLE_IMAGE_FILENAME.test(filename)) {
      return "/media/vehicles/" + filename + "?v=2";
    }
  }

  return API_BASE + normalized;
}

/**
 * Uploaded vehicle photos use the same-origin media proxy. Request them
 * directly instead of routing them through Next.js image optimization so
 * the frontend media route can proxy the persistent backend upload volume.
 */
export function shouldUnoptimizeVehicleImage(src: string): boolean {
  return !src.startsWith("/") || src.startsWith("/media/vehicles/");
}
