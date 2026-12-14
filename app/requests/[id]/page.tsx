import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { chooseOfferAction } from "@/lib/actions";
import { requireActor } from "@/lib/auth/guard";
import { naira, timeLeft } from "@/lib/format";
import { rankOffers } from "@/lib/offers";
import {
  getPrescription,
  getRequest,
  listOfferSummaries,
  listPrescriptionItems,
  listRecipients,
  merchantById,
} from "@/lib/store";

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requireActor(["patient", "admin"], `/requests/${id}`);

  const request = await getRequest(id);
  if (!request) notFound();
  if (actor.role !== "admin" && request.patientId !== actor.sub) notFound();

  const prescription = await getPrescription(request.prescriptionId);
  if (!prescription) notFound();

  const items = await listPrescriptionItems(prescription.id);
  const recipients = await listRecipients(request.id);
  const offers = rankOffers(await listOfferSummaries(request.id));
  const bestId = offers[0]?.offer.id;
  const responded = recipients.filter((r) => r.state === "responded").length;

  // Resolve store names for the "notified" list up front; the map is async now.
  const recipientBadges = (
    await Promise.all(
      recipients.map(async (recipient) => {
        const merchant = await merchantById(recipient.merchantId);
        return merchant ? { id: recipient.id, name: merchant.name, area: merchant.area } : null;
      }),
    )
  ).filter((entry): entry is { id: string; name: string; area: string } => entry !== null);

  return (
    <div className="stack">
      <AutoRefresh seconds={8} />

      <header className="between">
        <div>
          <p className="eyebrow">Step 3 of 3</p>
          <h1>Who has your medicines</h1>
          <p className="lede mb-0">
            {offers.length === 0
              ? "We are asking the pharmacies that are online right now."
              : "Compare what each store can fill and what it costs, then choose one."}
          </p>
        </div>
        <div className="row">
          <span className={`badge ${request.status === "collecting" ? "info" : "warn"}`}>
            <span className="dot" />
            {request.status === "collecting" ? timeLeft(request.expiresAt) : request.status}
          </span>
          <span className="badge">
            {responded}/{recipients.length} replied
          </span>
        </div>
      </header>

      <section className="card">
        <div className="card-head">
          <div>
            <h2 className="mt-0">Your prescription</h2>
            <p className="tiny muted mb-0">
              {items.length} medicines · sent to {recipients.length} pharmacies within{" "}
              {request.radiusKm} km
            </p>
          </div>
          <Link className="button ghost small" href={`/prescriptions/${prescription.id}`}>
            View scan
          </Link>
        </div>
        <div className="grid grid-3">
          {items.map((item) => (
            <div key={item.id} className="card tight" style={{ background: "var(--panel-2)" }}>
              <p className="tiny muted mb-0">Line {item.lineNo}</p>
              <p className="small strong mb-0">
                {item.name}
                {item.strength ? ` ${item.strength}` : ""}
              </p>
              <p className="tiny muted mb-0">{item.quantity ?? "?"} units</p>
            </div>
          ))}
        </div>
      </section>

      {offers.length === 0 ? (
        <section className="card">
          <h2 className="mt-0">Waiting for the first answer</h2>
          <p className="small muted">These pharmacies were notified and can see your scan:</p>
          <div className="row">
            {recipientBadges.map((entry) => (
              <span className="badge" key={entry.id}>
                {entry.name} · {entry.area}
              </span>
            ))}
          </div>
          <div className="card-foot">
            <p className="small muted mb-0">
              Running the demo? Open <Link href="/pharmacy">the pharmacy side</Link> in another tab
              and answer the request as one of these stores.
            </p>
          </div>
        </section>
      ) : (
        <section className="stack">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Pharmacy</th>
                  <th>Area</th>
                  <th>Covers</th>
                  <th className="num">Basket</th>
                  <th className="num">Delivery</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {offers.map((summary) => {
                  const isBest = summary.offer.id === bestId;
                  return (
                    <tr key={summary.offer.id} className={isBest ? "best" : undefined}>
                      <td>
                        <div className="small strong">{summary.merchant.name}</div>
                        {summary.offer.note && (
                          <div className="tiny muted">{summary.offer.note}</div>
                        )}
                      </td>
                      <td className="small muted">{summary.merchant.area}</td>
                      <td>
                        <span
                          className={`badge ${
                            summary.coverage === 1
                              ? "ok"
                              : summary.coverage >= 0.5
                                ? "warn"
                                : "danger"
                          }`}
                        >
                          {summary.coveredLines}/{summary.totalLines} lines
                        </span>
                        {summary.missingItemIds.length > 0 && (
                          <div className="tiny muted">missing {summary.missingItemIds.length}</div>
                        )}
                      </td>
                      <td className="num small">{naira(summary.itemsTotalNgn)}</td>
                      <td className="num small muted">{naira(800)}</td>
                      <td className="num">
                        <form action={chooseOfferAction}>
                          <input type="hidden" name="offerId" value={summary.offer.id} />
                          <button className="button small" type="submit">
                            Choose
                          </button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="tiny muted mb-0">
            Baskets show only the medicines each store confirmed. Prices are what the pharmacy
            quoted moments ago, in naira.
          </p>
        </section>
      )}
    </div>
  );
}
