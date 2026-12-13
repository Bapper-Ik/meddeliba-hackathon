import type { Metadata, Viewport } from "next";
import "./globals.css";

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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <a className="brand" href="/">
            <span className="mark" aria-hidden="true" />
            medDeliba
          </a>
          <nav className="nav">
            <a href="/prescriptions/new">Upload prescription</a>
            <a href="/orders">My orders</a>
            <a href="/pharmacy">Pharmacies</a>
            <a href="/courier">Riders</a>
          </nav>
        </header>
        <main className="page">{children}</main>
        <footer className="footer">
          <span>medDeliba — built for the Amplify Your Ideas hackathon.</span>
        </footer>
      </body>
    </html>
  );
}
