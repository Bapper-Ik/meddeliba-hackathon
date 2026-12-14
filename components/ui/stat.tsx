import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Stat({
  label,
  value,
  hint,
  tone = "neutral",
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "neutral" | "brand" | "warning" | "danger";
  icon?: ReactNode;
}) {
  const tones = {
    neutral: "text-ink",
    brand: "text-brand-700",
    warning: "text-warn-700",
    danger: "text-danger-600",
  };

  return (
    <div className="rounded-xl border border-line bg-surface p-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[12px] font-medium tracking-wide text-ink-muted uppercase">{label}</p>
        {icon && <span className="text-ink-soft">{icon}</span>}
      </div>
      <p className={cn("mt-2 text-2xl font-semibold tabular-nums", tones[tone])}>{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}
