import Link from "next/link";
import { buttonStyles } from "@/components/ui/button";
import { IconSearch } from "@/components/ui/icons";

export const metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-surface-sunken text-ink-muted">
        <IconSearch className="size-6" />
      </span>
      <p className="mt-5 text-[11px] font-semibold tracking-[0.14em] text-ink-soft uppercase">
        404
      </p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">
        We could not find that
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">
        The page may have moved, or it belongs to a different account.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Link href="/" className={buttonStyles({ size: "md" })}>
          Home
        </Link>
        <Link href="/orders" className={buttonStyles({ variant: "secondary", size: "md" })}>
          My orders
        </Link>
      </div>
    </div>
  );
}
