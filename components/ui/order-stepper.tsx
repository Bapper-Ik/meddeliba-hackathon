import { cn } from "@/lib/cn";
import { orderStatusLabel } from "@/lib/format";
import { IconCheck } from "./icons";

const STEPS = ["paid", "packing", "ready_for_pickup", "picked_up", "delivering", "delivered"];

const POSITION: Record<string, number> = {
  awaiting_payment: -1,
  paid: 0,
  packing: 1,
  ready_for_pickup: 2,
  assigned: 2,
  picked_up: 3,
  delivering: 4,
  delivered: 5,
  cancelled: -2,
};

export function OrderStepper({ status }: { status: string }) {
  if (status === "cancelled") {
    return (
      <div className="rounded-xl border border-danger-100 bg-danger-50 px-4 py-3 text-sm text-danger-700">
        This order was cancelled. Nothing further will be dispatched.
      </div>
    );
  }

  // A delivered order has completed every step; there is no "current" one.
  const current = status === "delivered" ? STEPS.length : (POSITION[status] ?? -1);

  return (
    <ol className="flex min-w-max items-center gap-0 overflow-x-auto rounded-xl border border-line bg-surface px-4 py-3 shadow-card sm:min-w-0">
      {STEPS.map((step, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li key={step} className="flex flex-1 items-center gap-2 last:flex-none">
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold",
                done && "border-brand-600 bg-brand-600 text-white",
                active && "border-brand-600 bg-brand-50 text-brand-700 ring-4 ring-brand-100",
                !done && !active && "border-line-strong bg-surface text-ink-soft",
              )}
            >
              {done ? <IconCheck className="size-3.5" /> : index + 1}
            </span>
            <span
              className={cn(
                "text-[12px] font-medium whitespace-nowrap",
                active ? "text-ink" : done ? "text-brand-800" : "text-ink-soft",
              )}
            >
              {orderStatusLabel(step)}
            </span>
            {index < STEPS.length - 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  "mx-2 hidden h-px flex-1 sm:block",
                  done ? "bg-brand-500" : "bg-line",
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
