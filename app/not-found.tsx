import Link from "next/link";

export const metadata = { title: "Not found — medDeliba" };

export default function NotFound() {
  return (
    <div className="stack" style={{ maxWidth: 560, margin: "40px auto" }}>
      <p className="eyebrow">404</p>
      <h1>We could not find that</h1>
      <p className="lede">The page may have moved, or it belongs to a different account.</p>
      <div className="row">
        <Link className="button" href="/">
          Home
        </Link>
        <Link className="button ghost" href="/orders">
          My orders
        </Link>
      </div>
    </div>
  );
}
