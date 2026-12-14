import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const inputClass = cn(
  "h-10 w-full rounded-lg border border-line-strong bg-white px-3 text-sm text-ink shadow-xs",
  "placeholder:text-ink-soft",
  "focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:outline-none",
  "disabled:cursor-not-allowed disabled:bg-surface-muted",
);

export function Label({ className, ...props }: ComponentProps<"label">) {
  return (
    <label className={cn("mb-1.5 block text-[13px] font-medium text-ink", className)} {...props} />
  );
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(inputClass, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(inputClass, "h-auto min-h-20 py-2 leading-relaxed", className)}
      {...props}
    />
  );
}

export function Hint({ className, ...props }: ComponentProps<"p">) {
  return <p className={cn("mt-1.5 text-xs text-ink-muted", className)} {...props} />;
}

export function Field({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("min-w-0", className)} {...props} />;
}
