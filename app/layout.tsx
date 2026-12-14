import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { signOutAction } from "@/lib/auth/actions";
import { getSession } from "@/lib/auth/session";
import type { SessionActor } from "@/lib/auth/token";
import { LogoMark, IconLogOut, IconPill } from "@/components/ui/icons";
import { NavLinks, type NavItem } from "@/components/shell/nav-links";

export const metadata: Metadata = {
  title: {
    default: "medDeliba — prescriptions, sourced and delivered",
    template: "%s — medDeliba",
  },
  description:
    "Upload a prescription, and medDeliba finds every medicine across nearby pharmacies and gets it to your door.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f4f7f9",
};

const ROLE_LABEL: Record<SessionActor["role"], string> = {
  patient: "Patient",
  pharmacy: "Pharmacy",
  rider: "Rider",
  admin: "Operations",
};

function navItemsFor(actor: SessionActor): NavItem[] {
  switch (actor.role) {
    case "patient":
      return [
        { href: "/orders", label: "My orders", icon: "orders" },
        { href: "/prescriptions/new", label: "New prescription", icon: "upload" },
      ];
    case "pharmacy":
      return [{ href: "/pharmacy", label: "Store dashboard", icon: "store" }];
    case "rider":
      return [{ href: "/courier", label: "Deliveries", icon: "rider" }];
    case "admin":
      return [
        { href: "/ops", label: "Operations", icon: "ops" },
        { href: "/pharmacy", label: "Pharmacies", icon: "store" },
      ];
  }
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-lg">
      <LogoMark className="size-8 text-brand-600" />
      <span className="flex flex-col leading-none">
        <span className="text-[15px] font-semibold tracking-tight text-ink">medDeliba</span>
        <span className="mt-1 text-[10px] font-medium tracking-[0.12em] text-ink-soft uppercase">
          Care logistics
        </span>
      </span>
    </Link>
  );
}

function IdentityCard({ actor }: { actor: SessionActor }) {
  return (
    <div className="rounded-xl border border-line bg-surface-muted p-3">
      <div className="flex items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[12px] font-semibold text-brand-800">
          {actor.name.slice(0, 1)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-ink">{actor.name}</p>
          <p className="text-[11px] text-ink-muted">
            {ROLE_LABEL[actor.role]}
            {actor.merchantSlug ? " staff" : ""}
          </p>
        </div>
      </div>
      <form action={signOutAction} className="mt-3">
        <button
          type="submit"
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-white px-3 py-1.5 text-[12px] font-medium text-ink-muted transition-colors hover:text-ink"
        >
          <IconLogOut className="size-3.5" />
          Sign out
        </button>
      </form>
    </div>
  );
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const actor = await getSession();

  return (
    <html lang="en">
      <body className="min-h-dvh bg-canvas text-ink antialiased">
        <a className="skip-link" href="#main">
          Skip to content
        </a>

        {actor ? (
          <div className="flex min-h-dvh">
            <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface px-4 py-5 lg:flex">
              <div className="px-2">
                <Brand />
              </div>

              <p className="mt-7 mb-2 px-3 text-[10px] font-semibold tracking-[0.14em] text-ink-soft uppercase">
                Workspace
              </p>
              <NavLinks items={navItemsFor(actor)} />

              <div className="mt-auto space-y-3 pt-6">
                <Link
                  href="/"
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
                >
                  <IconPill className="size-4 text-ink-soft" />
                  About medDeliba
                </Link>
                <IdentityCard actor={actor} />
              </div>
            </aside>

            <div className="flex min-w-0 flex-1 flex-col">
              <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-surface/95 px-4 py-3 backdrop-blur lg:hidden">
                <Brand />
                <div className="ml-auto flex items-center gap-2">
                  <span className="rounded-full border border-line bg-surface-muted px-2.5 py-1 text-[11px] font-medium text-ink-muted">
                    {ROLE_LABEL[actor.role]}
                  </span>
                  <form action={signOutAction}>
                    <button
                      type="submit"
                      className="rounded-lg border border-line-strong bg-white px-2.5 py-1.5 text-xs font-medium text-ink-muted"
                    >
                      Sign out
                    </button>
                  </form>
                </div>
              </header>
              <div className="border-b border-line bg-surface px-4 py-2 lg:hidden">
                <NavLinks items={navItemsFor(actor)} orientation="horizontal" />
              </div>

              <main
                id="main"
                className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-9"
              >
                {children}
              </main>

              <footer className="border-t border-line px-4 py-4 text-[11px] text-ink-soft sm:px-6 lg:px-8">
                medDeliba · built for the Amplify Your Ideas hackathon
              </footer>
            </div>
          </div>
        ) : (
          <div className="flex min-h-dvh flex-col">
            <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur">
              <div className="mx-auto flex w-full max-w-6xl items-center gap-4 px-4 py-3 sm:px-6 lg:px-8">
                <Brand />
                <nav aria-label="Main" className="ml-auto hidden items-center gap-6 sm:flex">
                  <Link
                    href="/#how-it-works"
                    className="text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
                  >
                    How it works
                  </Link>
                  <Link
                    href="/#for-pharmacies"
                    className="text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
                  >
                    For pharmacies
                  </Link>
                </nav>
                <Link
                  href="/sign-in"
                  className="ml-auto inline-flex h-9 items-center justify-center rounded-lg bg-brand-600 px-4 text-[13px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 sm:ml-0"
                >
                  Sign in
                </Link>
              </div>
            </header>

            <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
              {children}
            </main>

            <footer className="border-t border-line bg-surface">
              <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-[11px] text-ink-soft sm:px-6 lg:px-8">
                <span>medDeliba · built for the Amplify Your Ideas hackathon</span>
                <span>Lagos, Nigeria · prices in naira</span>
              </div>
            </footer>
          </div>
        )}
      </body>
    </html>
  );
}
