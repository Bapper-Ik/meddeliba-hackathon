import { z } from "zod";

/**
 * Server configuration, validated once at first use.
 *
 * Validation is lazy on purpose: `next build` evaluates page modules without the
 * runtime environment, so a module-level parse would break a legitimate build.
 * Anything that needs configuration calls `config()` inside a request instead.
 */

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  /** The project's assigned Region. Resources outside it are denied by SCP. */
  MEDDELIBA_AWS_REGION: z
    .string()
    .regex(/^[a-z]{2}-[a-z]+-\d$/, "must look like eu-north-1")
    .default("eu-north-1"),

  MEDDELIBA_TABLE: z
    .string()
    .regex(/^[A-Za-z0-9_.-]{3,255}$/, "not a valid DynamoDB table name")
    .default("meddeliba"),

  MEDDELIBA_SCANS_BUCKET: z
    .string()
    .regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/, "not a valid S3 bucket name")
    .default("meddeliba-scans-847169883901"),

  /** At least 32 bytes of entropy. Required in production. */
  MEDDELIBA_SESSION_SECRET: z.string().min(32).optional(),

  /** Shared access code for the demo identity directory. Required in production. */
  MEDDELIBA_ACCESS_CODE: z.string().min(8).optional(),
});

export type AppConfig = z.infer<typeof envSchema>;

let cached: AppConfig | null = null;

export function config(): AppConfig {
  if (cached) return cached;

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid server configuration — ${detail}`);
  }

  cached = parsed.data;
  return cached;
}

export function isProduction(): boolean {
  return config().NODE_ENV === "production";
}
