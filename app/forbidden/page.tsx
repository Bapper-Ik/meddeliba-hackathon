import Link from "next/link";

export const metadata = { title: "No access — medDeliba" };

export default function ForbiddenPage() {
  return (
    <div className="stack" style={{ maxWidth: 560, margin: "40px auto" }}>
      <p className="eyebrow">403</p>
      <h1>That area is not yours</h1>
      <p className="lede">
        Your account does not have access to this page. If you think that is wrong, sign in with the
        identity that owns the store, prescription or delivery.
      </p>
      <div className="row">
        <Link className="button" href="/sign-in">
          Switch identity
        </Link>
        <Link className="button ghost" href="/">
          Home
        </Link>
      </div>
    </div>
  );
}
