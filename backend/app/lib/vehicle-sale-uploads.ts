import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const MAX_AGREEMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Map([
  ["image/jpeg", { extension: "jpg", contentType: "image/jpeg" }],
  ["image/png", { extension: "png", contentType: "image/png" }],
  ["image/webp", { extension: "webp", contentType: "image/webp" }],
]);

function agreementDirectory() {
  return join(process.env.UPLOAD_DIR || join(process.cwd(), "uploads", "vehicles"), "sale-agreements");
}

function hasValidSignature(buffer: Buffer, mimeType: string) {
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
  return false;
}

export async function saveSaleAgreement(file: File) {
  const type = ALLOWED_TYPES.get(file.type);
  if (!type) throw new Error("Upload the sale agreement as a JPG, PNG or WebP picture.");
  if (file.size <= 0 || file.size > MAX_AGREEMENT_BYTES) {
    throw new Error("The sale agreement picture must be smaller than 10 MB.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!hasValidSignature(buffer, file.type)) {
    throw new Error("The uploaded sale agreement is not a valid " + file.type + " image.");
  }

  await mkdir(agreementDirectory(), { recursive: true });
  const filename = randomUUID() + "." + type.extension;
  await writeFile(join(agreementDirectory(), filename), buffer, { flag: "wx" });
  return { filename, contentType: type.contentType };
}

function isSafeFilename(filename: string) {
  return /^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(filename);
}

export async function readSaleAgreement(filename: string) {
  if (!isSafeFilename(filename)) return null;
  try {
    const buffer = await readFile(join(agreementDirectory(), filename));
    const extension = filename.split(".").pop()?.toLowerCase();
    const contentType = extension === "jpg" ? "image/jpeg" : extension === "png" ? "image/png" : "image/webp";
    return { buffer, contentType };
  } catch {
    return null;
  }
}

export async function deleteSaleAgreement(filename: string) {
  if (!isSafeFilename(filename)) return;
  try {
    await unlink(join(agreementDirectory(), filename));
  } catch {
    // Missing files should not block sale-record cleanup.
  }
}
