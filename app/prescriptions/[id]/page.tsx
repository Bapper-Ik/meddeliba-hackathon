import Link from "next/link";
import { notFound } from "next/navigation";
import { broadcastAction, confirmLineAction } from "@/lib/actions";
import { requirePatient } from "@/lib/auth/guard";
import { drugById } from "@/lib/catalogue";
import { getPrescription, listPrescriptionItems, pendingItemCount } from "@/lib/store";

export default async function ReviewPrescriptionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requirePatient(`/prescriptions/${id}`);

  const prescription = await getPrescription(id);
  if (!prescription) notFound();
  // A patient must not learn that another patient's prescription id exists.
  if (actor.role !== "admin" && prescription.patientId !== actor.sub) notFound();

  const items = await listPrescriptionItems(prescription.id);
  const pending = await pendingItemCount(prescription.id);

  return (
    <div className="stack">
      <header>
        <p className="eyebrow">Step 2 of 3</p>
        <h1>Check what we read</h1>
        <p className="lede">
          Every line below was taken from your prescription. Lines we were not sure about are
          flagged — please correct them, because pharmacies will dispense against this list.
        </p>
      </header>

      {prescription.extractionMode === "fixture" && (
        <div className="notice">
          <strong>Sample mode.</strong> These lines come from the demo prescription, not from a
          model reading your image.
        </div>
      )}

      <div className="split">
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Your prescription</h2>
              <p className="tiny muted mb-0">
                {prescription.prescriberName ?? "Prescriber not detected"}
                {prescription.prescriberClinic ? ` · ${prescription.prescriberClinic}` : ""}
              </p>
            </div>
            <span className="badge info">{items.length} lines</span>
          </div>
          <div className="scan">
            <img src={prescription.imageUrl} alt="Uploaded prescription" />
          </div>
          {prescription.unreadable.length > 0 && (
            <div className="card-foot">
              <h3 className="mt-0">Could not be read</h3>
              <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
                {prescription.unreadable.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="stack">
          {prescription.notes && (
            <div className="notice">
              <strong>Check with your pharmacist:</strong> {prescription.notes}
            </div>
          )}

          {items.map((item) => {
            const drug = drugById(item.drugId);
            const needsAttention = !item.confirmed || item.confidence < 0.6;
            return (
              <article className="card tight" key={item.id}>
                <div className="between">
                  <div>
                    <p className="tiny muted mb-0">Line {item.lineNo}</p>
                    <h3 className="mt-0">
                      {item.name}
                      {item.strength ? ` ${item.strength}` : ""}
                    </h3>
                    <p className="small muted mb-0">
                      {item.dosage ?? "Dosage not stated"}
                      {item.quantity ? ` · ${item.quantity} units` : ""}
                    </p>
                  </div>
                  <span
                    className={`badge ${needsAttention ? "warn" : "ok"}`}
                    title={`Extraction confidence ${(item.confidence * 100).toFixed(0)}%`}
                  >
                    {item.confirmed ? "Confirmed" : "Needs a check"}
                  </span>
                </div>

                <p className="tiny muted mt-1">
                  Written as: <span className="mono">{item.rawText}</span>
                  {drug ? ` · matched to ${drug.name} ${drug.strength}` : " · no catalogue match"}
                </p>

                {!item.confirmed && (
                  <form action={confirmLineAction} className="mt-1">
                    <input type="hidden" name="itemId" value={item.id} />
                    <input type="hidden" name="prescriptionId" value={prescription.id} />
                    <div className="row">
                      <div className="field" style={{ flex: "1 1 150px" }}>
                        <label className="label" htmlFor={`name-${item.id}`}>
                          Medicine
                        </label>
                        <input
                          className="input"
                          id={`name-${item.id}`}
                          name="name"
                          defaultValue={item.name}
                          required
                        />
                      </div>
                      <div className="field" style={{ flex: "0 1 120px" }}>
                        <label className="label" htmlFor={`strength-${item.id}`}>
                          Strength
                        </label>
                        <input
                          className="input"
                          id={`strength-${item.id}`}
                          name="strength"
                          defaultValue={item.strength ?? ""}
                          placeholder="500 mg"
                        />
                      </div>
                      <button
                        className="button small"
                        type="submit"
                        style={{ alignSelf: "flex-end" }}
                      >
                        Confirm
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}

          <div className="card">
            <h2 className="mt-0">
              {pending === 0
                ? "Everything checks out"
                : `${pending} line${pending === 1 ? "" : "s"} to confirm`}
            </h2>
            <p className="small muted">
              When you send this, every pharmacy that is online right now gets the list and your
              scan. They answer with what they have and at what price.
            </p>
            <form action={broadcastAction}>
              <input type="hidden" name="prescriptionId" value={prescription.id} />
              <button className="button block" type="submit" disabled={pending > 0}>
                {pending > 0 ? "Confirm the flagged lines first" : "Ask nearby pharmacies"}
              </button>
            </form>
            <p className="tiny muted mt-1 mb-0">
              Step 3 of 3 · <Link href="/prescriptions/new">start over</Link>
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
