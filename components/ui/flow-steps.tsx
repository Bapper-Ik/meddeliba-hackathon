import { cn } from "@/lib/cn";
import { IconCheck } from "./icons";

const QUOTE_STEPS = ["Upload scan", "Check lines", "Compare & pay"];

export function FlowSteps({ current }: { current: 0 | 1 | 2 }) {
  return (
    <ol className="flex flex-wrap items-center gap-2 text-[12px]">
      {QUOTE_STEPS.map((label, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium",
                done && "border-brand-200 bg-brand-50 text-brand-800",
                active && "border-brand-600 bg-brand-600 text-white",
                !done && !active && "border-line bg-surface text-ink-soft",
              )}
            >
              {done ? (
                <IconCheck className="size-3" />
              ) : (
                <span className="text-[10px] font-semibold tabular-nums">{index + 1}</span>
              )}
              {label}
            </span>
            {index < QUOTE_STEPS.length - 1 && (
              <span aria-hidden="true" className="h-px w-4 bg-line-strong" />
            )}
          </li>
        );
      })}
    </ol>
  );
}
