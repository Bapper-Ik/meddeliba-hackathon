import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { signOutAction } from "@/lib/auth/actions";
import { getSession } from "@/lib/auth/session";
import type { SessionActor } from "@/lib/auth/token";

export const metadata: Metadata = {
  title: "medDeliba — prescriptions, sourced and delivered",
  description:
    "Upload a prescription, and medDeliba finds every medicine across nearby pharmacies and gets it to you.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b1220",
};

const ROLE_LABEL: Record<SessionActor["role"], string> = {
  patient: "Patient",
  pharmacy: "Pharmacy",
  rider: "Rider",
  admin: "Operations",
};

function Navigation({ actor }: { actor: SessionActor | null }) {
  if (!actor) {
    return (
      <nav className="nav" aria-label="Main">
        <Link href="/#how-it-works">How it works</Link>
        <Link href="/#for-pharmacies">For pharmacies</Link>
      </nav>
    );
  }

  return (
    <nav className="nav" aria-label="Main">
      {actor.role === "patient" && (
        <>
          <Link href="/prescriptions/new">Upload prescription</Link>
          <Link href="/orders">My orders</Link>
        </>
      )}
      {actor.role === "pharmacy" && <Link href="/pharmacy">Store dashboard</Link>}
      {actor.role === "rider" && <Link href="/courier">Deliveries</Link>}
      {actor.role === "admin" && (
        <>
          <Link href="/ops">Operations</Link>
          <Link href="/pharmacy">All pharmacies</Link>
        </>
      )}
    </nav>
  );
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const actor = await getSession();

  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="topbar">
          <Link className="brand" href="/">
            <span className="mark" aria-hidden="true" />
            medDeliba
          </Link>
          <Navigation actor={actor} />
          <div className="session">
            {actor ? (
              <>
                <span className="badge">
                  {ROLE_LABEL[actor.role]} · {actor.name}
                </span>
                <form action={signOutAction}>
                  <button className="button ghost small" type="submit">
                    Sign out
                  </button>
                </form>
              </>
            ) : (
              <Link className="button small" href="/sign-in">
                Sign in
              </Link>
            )}
          </div>
        </header>
        <main className="page" id="main">
          {children}
        </main>
        <footer className="footer">
          <span>medDeliba — built for the Amplify Your Ideas hackathon.</span>
          {actor && (
            <Link className="tiny" href="/sign-in">
              Switch identity
            </Link>
          )}
        </footer>
      </body>
    </html>
  );
}
