import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Tone = "neutral" | "brand" | "success" | "warning" | "danger" | "info";

const TONES: Record<Tone, string> = {
  neutral: "border-line bg-surface-muted text-ink-muted",
  brand: "border-brand-200 bg-brand-50 text-brand-800",
  success: "border-brand-200 bg-brand-50 text-brand-800",
  warning: "border-warn-100 bg-warn-50 text-warn-700",
  danger: "border-danger-100 bg-danger-50 text-danger-700",
  info: "border-info-100 bg-info-50 text-info-700",
};

export function Badge({
  tone = "neutral",
  dot = false,
  className,
  children,
  ...props
}: ComponentProps<"span"> & { tone?: Tone; dot?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        TONES[tone],
        className,
      )}
      {...props}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}

/** Maps a domain status onto the badge tone used across patient and staff views. */
export function statusTone(status: string): Tone {
  if (status === "delivered") return "success";
  if (status === "cancelled") return "danger";
  if (status === "awaiting_payment") return "warning";
  if (status === "expired") return "danger";
  if (status === "collecting" || status === "ready") return "info";
  return "brand";
}
