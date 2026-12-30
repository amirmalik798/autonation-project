import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Map([
  ["image/jpeg", { extension: "jpg", contentType: "image/jpeg" }],
  ["image/png", { extension: "png", contentType: "image/png" }],
  ["image/webp", { extension: "webp", contentType: "image/webp" }],
  ["image/avif", { extension: "avif", contentType: "image/avif" }],
]);

function uploadDirectory() {
  return process.env.UPLOAD_DIR || join(process.cwd(), "uploads", "vehicles");
}

function isValidImageSignature(buffer: Buffer, mimeType: string) {
  if (mimeType === "image/jpeg") {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mimeType === "image/webp") {
    return buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP";
  }
  if (mimeType === "image/avif") {
    return buffer.length >= 12 &&
      buffer.subarray(4, 8).toString("ascii") === "ftyp" &&
      /^(avif|avis|mif1|msf1)$/.test(buffer.subarray(8, 12).toString("ascii"));
  }
  return false;
}

export async function saveVehicleImage(file: File) {
  const type = ALLOWED_TYPES.get(file.type);
  if (!type) throw new Error("Upload JPG, PNG, WebP or AVIF images only.");
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    throw new Error("Each vehicle image must be smaller than 8 MB.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!isValidImageSignature(buffer, file.type)) {
    throw new Error("An uploaded file does not contain a valid " + file.type + " image.");
  }

  await mkdir(uploadDirectory(), { recursive: true });
  const filename = randomUUID() + "." + type.extension;
  await writeFile(join(uploadDirectory(), filename), buffer, { flag: "wx" });

  return {
    filename,
    imageUrl: "/api/uploads/vehicles/" + filename,
    contentType: type.contentType,
  };
}

export async function saveVehicleImages(files: File[]) {
  if (files.length > 10) throw new Error("Upload no more than 10 photos per vehicle.");
  const saved: Array<{ filename: string; imageUrl: string; contentType: string }> = [];
  try {
    for (const file of files) saved.push(await saveVehicleImage(file));
    return saved;
  } catch (error) {
    await Promise.all(saved.map((item) => deleteVehicleImage(item.imageUrl)));
    throw error;
  }
}

function safeFilenameFromUrl(imageUrl: string) {
  const filename = imageUrl.startsWith("/api/uploads/vehicles/")
    ? imageUrl.slice("/api/uploads/vehicles/".length)
    : "";
  return /^[0-9a-f-]{36}\.(jpg|png|webp|avif)$/i.test(filename) ? filename : null;
}

export async function deleteVehicleImage(imageUrl: string) {
  const filename = safeFilenameFromUrl(imageUrl);
  if (!filename) return;
  try {
    await unlink(join(uploadDirectory(), filename));
  } catch {
    // A missing file should not block record cleanup.
  }
}

export async function readVehicleImage(filename: string) {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp|avif)$/i.test(filename)) return null;
  const path = join(uploadDirectory(), filename);
  try {
    const buffer = await readFile(path);
    const extension = filename.split(".").pop()?.toLowerCase();
    const contentType = extension === "jpg" || extension === "jpeg"
      ? "image/jpeg"
      : extension === "png"
        ? "image/png"
        : extension === "webp"
          ? "image/webp"
          : "image/avif";
    return { buffer, contentType };
  } catch {
    return null;
  }
}
