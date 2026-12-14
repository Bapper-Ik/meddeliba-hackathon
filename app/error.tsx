"use client";

import Link from "next/link";
import { useEffect } from "react";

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
    <div className="stack" style={{ maxWidth: 560, margin: "40px auto" }}>
      <p className="eyebrow">Something went wrong</p>
      <h1>That page did not load</h1>
      <p className="lede">
        The action was not completed. Nothing was charged and no order moved forward. Try again; if
        it keeps happening, the reference below helps us trace it.
      </p>
      {error.digest && <p className="tiny muted mono">Reference: {error.digest}</p>}
      <div className="row">
        <button className="button" type="button" onClick={reset}>
          Try again
        </button>
        <Link className="button ghost" href="/">
          Home
        </Link>
      </div>
    </div>
  );
}
