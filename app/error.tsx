"use client";

import Link from "next/link";
import { useEffect } from "react";
import { buttonStyles } from "@/components/ui/button";
import { IconAlert } from "@/components/ui/icons";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[ui] render failed", { digest: error.digest });
  }, [error.digest]);

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-danger-50 text-danger-600">
        <IconAlert className="size-6" />
      </span>
      <p className="mt-5 text-[11px] font-semibold tracking-[0.14em] text-ink-soft uppercase">
        Something went wrong
      </p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">
        That page did not load
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">
        The action was not completed. Nothing was charged and no order moved forward. Try again; if
        it keeps happening, the reference below helps us trace it.
      </p>
      {error.digest && (
        <p className="mt-3 rounded-md bg-surface-sunken px-2.5 py-1 font-mono text-[11px] text-ink-muted">
          Reference: {error.digest}
        </p>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={reset}
          className={buttonStyles({ variant: "primary", size: "md" })}
        >
          Try again
        </button>
        <Link href="/" className={buttonStyles({ variant: "secondary", size: "md" })}>
          Home
        </Link>
      </div>
    </div>
  );
}
