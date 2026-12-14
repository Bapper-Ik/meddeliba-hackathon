"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body>
        <main style={{ maxWidth: 560, margin: "60px auto", fontFamily: "system-ui, sans-serif" }}>
          <h1>medDeliba could not start this page</h1>
          <p>Please try again. Reference: {error.digest ?? "none"}.</p>
          <button type="button" onClick={reset}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
