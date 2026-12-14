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
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#f4f7f9",
          color: "#0b1b2b",
          fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
        }}
      >
        <main style={{ maxWidth: 440, padding: 24, textAlign: "center" }}>
          <p
            style={{
              fontSize: 11,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "#8494a4",
              fontWeight: 600,
            }}
          >
            medDeliba
          </p>
          <h1 style={{ margin: "8px 0 0", fontSize: 24, letterSpacing: "-0.02em" }}>
            This page could not start
          </h1>
          <p style={{ marginTop: 8, fontSize: 14, lineHeight: 1.6, color: "#5b6b7c" }}>
            Please try again. If it keeps happening, quote the reference below.
          </p>
          <p style={{ marginTop: 12, fontSize: 12, color: "#8494a4" }}>
            Reference: {error.digest ?? "none"}
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 20,
              height: 40,
              padding: "0 18px",
              border: 0,
              borderRadius: 8,
              background: "#059669",
              color: "white",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
