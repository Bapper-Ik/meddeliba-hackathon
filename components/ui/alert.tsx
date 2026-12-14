import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { IconAlert, IconCheck, IconInfo } from "./icons";

type Tone = "info" | "success" | "warning" | "danger";

const TONES: Record<Tone, { box: string; icon: string }> = {
  info: { box: "border-info-100 bg-info-50 text-info-700", icon: "text-info-700" },
  success: { box: "border-brand-200 bg-brand-50 text-brand-900", icon: "text-brand-700" },
  warning: { box: "border-warn-100 bg-warn-50 text-warn-700", icon: "text-warn-700" },
  danger: { box: "border-danger-100 bg-danger-50 text-danger-700", icon: "text-danger-600" },
};

const ICONS = {
  info: IconInfo,
  success: IconCheck,
  warning: IconAlert,
  danger: IconAlert,
};

export function Alert({
  tone = "info",
  title,
  className,
  children,
  ...props
}: ComponentProps<"div"> & { tone?: Tone; title?: string }) {
  const Icon = ICONS[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-lg border p-4 text-sm", TONES[tone].box, className)}
      {...props}
    >
      <Icon className={cn("mt-0.5 size-5 shrink-0", TONES[tone].icon)} />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        <div className={cn("leading-relaxed", title && "mt-0.5")}>{children}</div>
      </div>
    </div>
  );
}
