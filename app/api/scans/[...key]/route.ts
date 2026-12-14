import { getScan, isServableScanKey } from "@/lib/s3";

/**
 * Streams a private prescription scan to the patient or pharmacy.
 *
 * The browser never talks to S3: the object is fetched with the server's
 * credentials and relayed. That keeps the bucket private and means the merchant
 * preview works without presigned URLs or CORS.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const { key } = await params;
  const objectKey = key.join("/");

  if (!isServableScanKey(objectKey)) {
    return new Response("Not found", { status: 404 });
  }

  const object = await getScan(objectKey);
  if (!object) {
    return new Response("Not found", { status: 404 });
  }

  const headers: Record<string, string> = {
    "content-type": object.contentType,
    // The key is unique per upload, so the bytes behind it never change.
    "cache-control": "private, max-age=86400",
  };
  if (object.contentLength) headers["content-length"] = object.contentLength;

  return new Response(object.body, { status: 200, headers });
}
