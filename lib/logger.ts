/**
 * Structured application logging.
 *
 * One JSON object per line so CloudWatch Logs Insights can query fields directly
 * (`fields @timestamp, event, actorId, orderId`). Never pass secrets, scans, or
 * patient-identifying free text in `fields`.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogFields {
  actorId?: string;
  role?: string;
  orderId?: string;
  requestId?: string;
  prescriptionId?: string;
  merchantId?: string;
  courierId?: string;
  durationMs?: number;
  outcome?: string;
  [key: string]: unknown;
}

function emit(level: LogLevel, event: string, fields: LogFields = {}): void {
  const record = {
    ts: new Date().toISOString(),
    level,
    event,
    ...fields,
  };
  const line = JSON.stringify(record);

  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (event: string, fields?: LogFields) => emit("debug", event, fields),
  info: (event: string, fields?: LogFields) => emit("info", event, fields),
  warn: (event: string, fields?: LogFields) => emit("warn", event, fields),
  error: (event: string, fields?: LogFields) => emit("error", event, fields),
};
