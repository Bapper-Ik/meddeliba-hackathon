/**
 * Image validation for prescription uploads.
 *
 * The browser-supplied MIME type is a claim, not a fact. The first bytes are
 * checked against the container signatures Bedrock accepts, so a renamed
 * executable or an oversized TIFF never reaches S3 or the model.
 */

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export type SupportedImageType = "image/jpeg" | "image/png" | "image/webp";

export function sniffImageType(bytes: Buffer): SupportedImageType | null {
  if (bytes.length < 12) return null;

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.every((byte, index) => bytes[index] === byte)) {
    return "image/png";
  }

  if (
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export function extensionForType(type: SupportedImageType): string {
  return type === "image/jpeg" ? "jpg" : type.split("/")[1];
}
