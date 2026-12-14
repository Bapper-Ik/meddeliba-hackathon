import Link from "next/link";
import { signInAction } from "@/lib/auth/actions";
import { demoIdentities } from "@/lib/auth/directory";
import { safeNextPath } from "@/lib/auth/guard";
import { getSession } from "@/lib/auth/session";
import { config } from "@/lib/config";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Hint, Input, Label } from "@/components/ui/field";
import { LogoMark, IconArrowLeft, IconShield } from "@/components/ui/icons";

export const dynamic = "force-dynamic";

export const metadata = { title: "Sign in" };

const ROLE_LABEL: Record<string, string> = {
  patient: "Patient",
  pharmacy: "Pharmacy staff",
  rider: "Rider",
  admin: "Operations",
};

const ROLE_ORDER = ["patient", "pharmacy", "rider", "admin"] as const;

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
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
        >
          <IconArrowLeft className="size-4" />
          Back to the home page
        </Link>

        <header className="mt-5">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-brand-700 uppercase">
            Sign in
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink">
            Choose your identity
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-muted">
            Every screen in medDeliba is scoped to the role you sign in with. A patient sees their
            own prescriptions and orders, a pharmacy sees only the requests sent to its store, and a
            rider sees only the packages they can collect.
          </p>
        </header>

        {session && (
          <Alert tone="info" className="mt-5" title="You are already signed in">
            Signed in as <strong>{session.name}</strong>. Submitting this form switches identity.
          </Alert>
        )}

        {error && (
          <Alert tone="danger" className="mt-5" title="Could not sign in">
            {error}
          </Alert>
        )}

        <form action={signInAction} className="mt-6">
          <input type="hidden" name="next" value={nextPath} />

          <div className="space-y-5">
            {ROLE_ORDER.map((role) => {
              const group = identities.filter((identity) => identity.role === role);
              if (group.length === 0) return null;

              return (
                <fieldset key={role}>
                  <legend className="mb-2 flex items-center gap-2 text-[11px] font-semibold tracking-[0.12em] text-ink-soft uppercase">
                    {ROLE_LABEL[role]}
                    <span className="rounded-full bg-surface-sunken px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted normal-case">
                      {group.length}
                    </span>
                  </legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {group.map((identity) => (
                      <label
                        key={identity.id}
                        className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface p-3 shadow-card transition-colors hover:border-line-strong has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50 has-[:checked]:ring-1 has-[:checked]:ring-brand-500/30"
                      >
                        <input
                          type="radio"
                          name="identity"
                          value={identity.id}
                          defaultChecked={role === "patient"}
                          required
                          className="mt-0.5 size-4 accent-brand-600"
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-semibold text-ink">
                            {identity.name}
                          </span>
                          <span className="mt-0.5 block text-[11.5px] leading-snug text-ink-muted">
                            {identity.detail}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              );
            })}
          </div>

          <div className="mt-6 rounded-xl border border-line bg-surface p-5 shadow-card">
            <Field>
              <Label htmlFor="code">Access code</Label>
              <Input
                id="code"
                name="code"
                type="password"
                autoComplete="current-password"
                placeholder="Enter the code from the submission notes"
                required
              />
              <Hint>
                {development
                  ? "Development access code: meddeliba-demo"
                  : "The reviewer access code is in the hackathon submission notes."}
              </Hint>
            </Field>

            <Button type="submit" size="lg" className="mt-4 w-full">
              Sign in
            </Button>
          </div>
        </form>
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
          <LogoMark className="size-10 text-brand-600" />
          <h2 className="mt-4 text-base font-semibold text-ink">A demo with real boundaries</h2>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
            This is a working system, not a click-through. Sessions are signed and stored in an
            HttpOnly cookie; every page and server action checks the role and ownership on the
            server.
          </p>

          <ul className="mt-4 space-y-2.5 border-t border-line pt-4">
            {[
              "Cross-tenant reads return 404, not 403.",
              "Prescription scans are streamed only to the patient and the notified stores.",
              "Orders move through an enforced state machine, not a free-form status field.",
            ].map((line) => (
              <li key={line} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-muted">
                <IconShield className="mt-0.5 size-4 shrink-0 text-brand-600" />
                {line}
              </li>
            ))}
          </ul>

          <p className="mt-4 rounded-lg bg-surface-muted p-3 text-[11.5px] leading-relaxed text-ink-muted">
            In production, pharmacy staff and riders would federate through Cognito. The signed
            session, guards and audit events stay exactly the same.
          </p>
        </div>
      </aside>
    </div>
  );
}
