import { resolveCredentials, signRequest } from "./aws/sigv4";

/**
 * Prescription scans live in S3, not in DynamoDB.
 *
 * A photographed prescription is megabytes; a DynamoDB item is capped at 400 KB.
 * Keeping the bytes in S3 lets any size photo through, lets the merchant preview
 * the real scan, and keeps the same object usable later by a pharmacy's PMS.
 *
 * The bucket is private. The app reads objects server-side and streams them
 * through /api/scans, so no object is ever publicly addressable.
 */

export const SCANS_REGION = process.env.MEDDELIBA_AWS_REGION ?? "eu-north-1";
export const SCANS_BUCKET =
  process.env.MEDDELIBA_SCANS_BUCKET ?? "meddeliba-scans-847169883901";

function endpoint(): string {
  return `${SCANS_BUCKET}.s3.${SCANS_REGION}.amazonaws.com`;
}

function requireCredentials() {
  const credentials = resolveCredentials();
  if (!credentials) {
    throw new Error(
      "No AWS credentials found, so the prescription scan cannot be stored.",
    );
  }
  return credentials;
}

export async function putScan(
  key: string,
  bytes: Buffer,
  contentType: string,
): Promise<void> {
  const host = endpoint();
  const path = `/${key}`;
  const signed = signRequest({
    service: "s3",
    region: SCANS_REGION,
    host,
    path,
    method: "PUT",
    body: bytes,
    credentials: requireCredentials(),
    contentType,
  });

  const response = await fetch(`https://${host}${path}`, {
    method: "PUT",
    headers: signed.headers,
    body: new Blob([Uint8Array.from(bytes)], { type: contentType }),
  });

  if (!response.ok) {
    throw new Error(
      `S3 rejected the scan upload (${response.status}): ${await response.text()}`,
    );
  }
}

export interface ScanObject {
  body: ReadableStream | null;
  contentType: string;
  contentLength: string | null;
}

export async function getScan(key: string): Promise<ScanObject | null> {
  const host = endpoint();
  const path = `/${key}`;
  const signed = signRequest({
    service: "s3",
    region: SCANS_REGION,
    host,
    path,
    method: "GET",
    credentials: requireCredentials(),
  });

  const response = await fetch(`https://${host}${path}`, {
    method: "GET",
    headers: signed.headers,
  });

  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`S3 could not read the scan (${response.status})`);
  }

  return {
    body: response.body,
    contentType: response.headers.get("content-type") ?? "application/octet-stream",
    contentLength: response.headers.get("content-length"),
  };
}

/** Object keys are unguessable, and only the scans prefix is served. */
export function isServableScanKey(key: string): boolean {
  return /^scans\/[A-Za-z0-9_-]{8,64}\.(jpg|jpeg|png|webp|gif)$/.test(key);
}

export function scanKey(extension: string): string {
  const token = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
  return `scans/${token}.${extension}`;
}
