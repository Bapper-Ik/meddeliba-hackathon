import Link from "next/link";
import { signInAction } from "@/lib/auth/actions";
import { demoIdentities } from "@/lib/auth/directory";
import { safeNextPath } from "@/lib/auth/guard";
import { getSession } from "@/lib/auth/session";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

const ROLE_LABEL: Record<string, string> = {
  patient: "Patient",
  pharmacy: "Pharmacy",
  rider: "Rider",
  admin: "Operations",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await searchParams;
  const session = await getSession();
  const identities = demoIdentities();
  const nextPath = safeNextPath(next, "");
  const development = config().NODE_ENV !== "production";

  return (
    <div className="stack" style={{ maxWidth: 880, margin: "0 auto" }}>
      <header>
        <p className="eyebrow">Sign in</p>
        <h1>Choose your identity</h1>
        <p className="lede">
          Every screen in medDeliba is scoped to the role you sign in with. A patient sees their own
          prescriptions and orders, a pharmacy sees only the requests sent to its store, and a rider
          sees only the packages they can collect.
        </p>
      </header>

      {session && (
        <div className="notice">
          You are signed in as <strong>{session.name}</strong>. Submitting this form switches
          identity.
        </div>
      )}

      {error && (
        <div className="notice danger">
          <strong>Could not sign in.</strong> {error}
        </div>
      )}

      <form action={signInAction} className="stack">
        <input type="hidden" name="next" value={nextPath} />

        <fieldset className="card" style={{ border: "1px solid var(--line)", padding: 16 }}>
          <legend className="label">Identity</legend>
          <div className="stack" style={{ gap: 8 }}>
            {(["patient", "pharmacy", "rider", "admin"] as const).map((role) => (
              <div key={role}>
                <p
                  className="tiny muted mb-0"
                  style={{ textTransform: "uppercase", letterSpacing: "0.08em" }}
                >
                  {ROLE_LABEL[role]}
                </p>
                {identities
                  .filter((identity) => identity.role === role)
                  .map((identity) => (
                    <label
                      key={identity.id}
                      className="check"
                      style={{ display: "flex", gap: 10, padding: "8px 0" }}
                    >
                      <input
                        type="radio"
                        name="identity"
                        value={identity.id}
                        defaultChecked={role === "patient"}
                        required
                      />
                      <span>
                        <span className="small strong">{identity.name}</span>
                        <span className="tiny muted"> — {identity.detail}</span>
                      </span>
                    </label>
                  ))}
              </div>
            ))}
          </div>
        </fieldset>

        <div className="card">
          <div className="field">
            <label className="label" htmlFor="code">
              Access code
            </label>
            <input
              className="input"
              id="code"
              name="code"
              type="password"
              autoComplete="current-password"
              required
            />
            <p className="tiny muted mt-1 mb-0">
              {development
                ? "Development access code: meddeliba-demo"
                : "The reviewer access code is included in the hackathon submission notes."}
            </p>
          </div>

          <button className="button block mt-2" type="submit">
            Sign in
          </button>
        </div>
      </form>

      <p className="tiny muted mb-0">
        <Link href="/">← Back to the home page</Link>
      </p>
    </div>
  );
}
