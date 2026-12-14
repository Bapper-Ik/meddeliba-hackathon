import { execFileSync } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/**
 * Minimal AWS SigV4 signer.
 *
 * Deliberately dependency free: the alternative is pulling the whole AWS SDK
 * into the Next.js bundle for one API call. It resolves credentials the same way
 * in both places the app runs —
 *
 *   - on Amplify SSR / Lambda, the execution role's credentials are already in
 *     the environment as AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN;
 *   - in local development, the CLI profile named by AWS_PROFILE (or MEDDELIBA_PROFILE)
 *     is read from ~/.aws/credentials.
 */

export interface AwsCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
}

interface CachedCreds {
  creds: AwsCredentials;
  expiresAt: number;
}

let cache: CachedCreds | null = null;
const CACHE_MS = 5 * 60_000;

function profileName(): string {
  return process.env.MEDDELIBA_AWS_PROFILE ?? process.env.AWS_PROFILE ?? "meddeliba";
}

interface IniSection {
  [key: string]: string;
}

/** Reads one profile from an INI-style AWS file without a parser dependency. */
function readIniProfile(path: string, profile: string): IniSection | null {
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    return null;
  }

  const wanted = new Set([profile, `profile ${profile}`]);
  let current: string | null = null;
  const section: IniSection = {};
  let found = false;

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith(";")) continue;

    const header = trimmed.match(/^\[(.+)]$/);
    if (header) {
      current = header[1].trim();
      if (wanted.has(current)) found = true;
      continue;
    }

    if (!found || current === null) continue;
    if (!wanted.has(current)) continue;

    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    section[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }

  return found ? section : null;
}

export function resolveCredentials(): AwsCredentials | null {
  if (cache && cache.expiresAt > Date.now()) return cache.creds;

  const envKey = process.env.AWS_ACCESS_KEY_ID;
  const envSecret = process.env.AWS_SECRET_ACCESS_KEY;
  if (envKey && envSecret) {
    const creds: AwsCredentials = {
      accessKeyId: envKey,
      secretAccessKey: envSecret,
      sessionToken: process.env.AWS_SESSION_TOKEN,
    };
    cache = { creds, expiresAt: Date.now() + CACHE_MS };
    return creds;
  }

  for (const file of ["credentials", "config"]) {
    const section = readIniProfile(join(homedir(), ".aws", file), profileName());
    if (!section) continue;
    const accessKeyId = section.aws_access_key_id;
    const secretAccessKey = section.aws_secret_access_key;
    if (!accessKeyId || !secretAccessKey) continue;
    const creds: AwsCredentials = {
      accessKeyId,
      secretAccessKey,
      sessionToken: section.aws_session_token,
    };
    cache = { creds, expiresAt: Date.now() + CACHE_MS };
    return creds;
  }

  // Profiles created by `aws login` keep no static keys in ~/.aws/credentials;
  // the CLI resolves them from its own session store. Borrow that when the
  // local machine has the AWS CLI, since there is nothing else to read.
  const exported = exportCredentialsViaCli();
  if (exported) {
    cache = { creds: exported, expiresAt: Date.now() + CACHE_MS };
    return exported;
  }

  return null;
}

/**
 * `aws configure export-credentials` prints the resolved session for a profile.
 * Used only when no static keys and no environment credentials exist, which is
 * exactly the local `aws login` case.
 */
function exportCredentialsViaCli(): AwsCredentials | null {
  try {
    const raw = execFileSync(
      "aws",
      ["configure", "export-credentials", "--profile", profileName()],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 10_000 },
    );
    const parsed = JSON.parse(raw) as {
      AccessKeyId?: string;
      SecretAccessKey?: string;
      SessionToken?: string;
    };
    if (!parsed.AccessKeyId || !parsed.SecretAccessKey) return null;
    return {
      accessKeyId: parsed.AccessKeyId,
      secretAccessKey: parsed.SecretAccessKey,
      sessionToken: parsed.SessionToken,
    };
  } catch {
    return null;
  }
}

function sha256Hex(data: string | Buffer): string {
  return createHash("sha256")
    .update(typeof data === "string" ? data : data)
    .digest("hex");
}

function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

/** RFC 3986 encoding, which SigV4 requires and encodeURIComponent mostly matches. */
function uriEncode(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

export interface SignedRequest {
  headers: Record<string, string>;
  body: string | Buffer;
}

/** Signs any request shape: JSON POST, S3 PUT, S3 GET. */
export function signRequest(params: {
  service: string;
  region: string;
  host: string;
  path: string;
  method?: string;
  body?: string | Buffer;
  credentials: AwsCredentials;
  contentType?: string;
  extraHeaders?: Record<string, string>;
}): SignedRequest {
  const { service, region, host, path, credentials } = params;
  const method = params.method ?? "POST";
  const body = params.body ?? "";

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);

  const payloadHash = sha256Hex(body);

  const headers: Record<string, string> = {
    host,
    "x-amz-date": amzDate,
    "x-amz-content-sha256": payloadHash,
  };
  // A GET with no body has no content type worth signing.
  if (params.contentType || method !== "GET") {
    headers["content-type"] = params.contentType ?? "application/json";
  }
  for (const [key, value] of Object.entries(params.extraHeaders ?? {})) {
    headers[key.toLowerCase()] = value;
  }
  if (credentials.sessionToken) {
    headers["x-amz-security-token"] = credentials.sessionToken;
  }

  const sortedKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k].trim()}\n`).join("");
  const signedHeaders = sortedKeys.join(";");

  // The path must arrive raw, unencoded. SigV4 canonicalises by URI-encoding the
  // raw bytes, so a caller that pre-encodes ":" to "%3A" signs a different string
  // than AWS computes ("%253A") and every request fails with a 403.
  const canonicalUri = path.split("/").map(uriEncode).join("/");

  const canonicalRequest = [
    method,
    canonicalUri || "/",
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");

  const kDate = hmac(`AWS4${credentials.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");

  headers.authorization =
    `AWS4-HMAC-SHA256 Credential=${credentials.accessKeyId}/${scope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return { headers, body };
}

/** Signs a JSON request: POST, no query string, JSON body. */
export function signJsonRequest(params: {
  service: string;
  region: string;
  host: string;
  path: string;
  body: string;
  credentials: AwsCredentials;
  contentType?: string;
  extraHeaders?: Record<string, string>;
}): { headers: Record<string, string>; body: string } {
  return signRequest(params) as { headers: Record<string, string>; body: string };
}

/** A service-side refusal with enough structure for callers to react to it. */
export class AwsServiceError extends Error {
  constructor(
    readonly service: string,
    readonly status: number,
    readonly type: string,
    message: string,
  ) {
    super(message);
    this.name = "AwsServiceError";
  }
}

/** Signed JSON POST, with the AWS error message surfaced rather than swallowed. */
export async function signedJsonPost(params: {
  service: string;
  region: string;
  url: string;
  path: string;
  payload: unknown;
  contentType?: string;
  extraHeaders?: Record<string, string>;
}): Promise<unknown> {
  const credentials = resolveCredentials();
  if (!credentials) {
    throw new Error(
      "No AWS credentials found. Set AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY, or run `aws login` for the configured profile.",
    );
  }

  const body = JSON.stringify(params.payload);
  const host = new URL(params.url).host;
  const signed = signJsonRequest({
    service: params.service,
    region: params.region,
    host,
    path: params.path,
    body,
    credentials,
    contentType: params.contentType,
    extraHeaders: params.extraHeaders,
  });

  const response = await fetch(params.url, {
    method: "POST",
    headers: signed.headers,
    body: signed.body,
  });

  const text = await response.text();
  if (!response.ok) {
    let message = text;
    let type = "";
    try {
      const parsed = JSON.parse(text) as {
        message?: string;
        Message?: string;
        __type?: string;
      };
      message = parsed.message ?? parsed.Message ?? text;
      type = (parsed.__type ?? "").split("#").pop() ?? "";
    } catch {
      /* keep raw text */
    }
    throw new AwsServiceError(params.service, response.status, type, message);
  }

  return text ? JSON.parse(text) : {};
}
