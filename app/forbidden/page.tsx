import Link from "next/link";
import { buttonStyles } from "@/components/ui/button";
import { IconShield } from "@/components/ui/icons";

export const metadata = { title: "No access" };

export default function ForbiddenPage() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-warn-50 text-warn-700">
        <IconShield className="size-6" />
      </span>
      <p className="mt-5 text-[11px] font-semibold tracking-[0.14em] text-ink-soft uppercase">
        403
      </p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">
        That area is not yours
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">
        Your account does not have access to this page. If you think that is wrong, sign in with the
        identity that owns the store, prescription or delivery.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Link href="/sign-in" className={buttonStyles({ size: "md" })}>
          Switch identity
        </Link>
        <Link href="/" className={buttonStyles({ variant: "secondary", size: "md" })}>
          Home
        </Link>
      </div>
    </div>
  );
}
