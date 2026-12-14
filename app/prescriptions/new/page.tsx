import Link from "next/link";
import { uploadPrescriptionAction } from "@/lib/actions";
import { requirePatient } from "@/lib/auth/guard";
import { extractionMode } from "@/lib/extraction";

// Reads live demo state on every request; prerendering would freeze it.
export const dynamic = "force-dynamic";

export default async function NewPrescriptionPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requirePatient("/prescriptions/new");
  const live = extractionMode() === "bedrock";
  const { error } = await searchParams;

  return (
    <div className="stack">
      <header>
        <p className="eyebrow">Step 1 of 3</p>
        <h1>Upload your prescription</h1>
        <p className="lede">
          Photograph the whole page in good light. That is the only thing you have to do — medDeliba
          reads it and takes it from here.
        </p>
      </header>

      {error && (
        <div className="notice danger">
          <strong>That did not work.</strong> {error}
        </div>
      )}

      {!live && (
        <div className="notice">
          <strong>Sample mode.</strong> Bedrock model access is not enabled on this AWS project yet,
          so uploads are read from the bundled sample prescription. The rest of the flow — pharmacy
          notification, offers, checkout and delivery — is fully live.
        </div>
      )}

      <div className="split">
        <section className="card">
          <h2>Take or choose a photo</h2>
          <form action={uploadPrescriptionAction} className="stack">
            <div className="field">
              <label className="label" htmlFor="prescription">
                Prescription image (PNG, JPEG or WebP, up to 8 MB)
              </label>
              <input
                className="input"
                id="prescription"
                name="prescription"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                capture="environment"
              />
            </div>
            <button className="button" type="submit">
              Read my prescription
            </button>
            <p className="tiny muted mb-0">
              Your prescription is only shared with pharmacies you send it to, and only for this
              request.
            </p>
          </form>

          <div className="card-foot">
            <h3>No photo handy?</h3>
            <p className="small muted">
              Load the sample prescription used in the demo — four medicines, one line written in
              shorthand, one that cannot be read.
            </p>
            <form action={uploadPrescriptionAction}>
              <input type="hidden" name="sample" value="1" />
              <button className="button ghost small" type="submit">
                Use the sample prescription
              </button>
            </form>
          </div>
        </section>

        <aside className="card">
          <h2>What happens next</h2>
          <ol className="small muted" style={{ paddingLeft: 18, margin: 0 }}>
            <li>We read each medicine, strength and quantity off the page.</li>
            <li>You check anything we were unsure about.</li>
            <li>Nearby pharmacies that are online are asked what they have today.</li>
            <li>You compare prices and choose the store, then check out.</li>
            <li>A rider collects the package and you follow it to your door.</li>
          </ol>
          <div className="card-foot">
            <Link className="small" href="/">
              ← Back to the start
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
