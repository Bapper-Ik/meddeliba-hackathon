import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { requirePharmacy } from "@/lib/auth/guard";
import { advanceOrderAction, submitOfferAction, toggleOnlineAction } from "@/lib/actions";
import { naira, orderStatusLabel, relativeTime } from "@/lib/format";
import { suggestedUnitPrice } from "@/lib/offers";
import {
  inboxForMerchant,
  listOrderItems,
  listOrdersForMerchant,
  merchantBySlug,
  merchantStats,
} from "@/lib/store";

export default async function PharmacyDashboardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const actor = await requirePharmacy(`/pharmacy/${slug}`);

  // Staff may only open their own store; administration may inspect any.
  if (actor.role !== "admin") {
    if (actor.merchantSlug !== slug) redirect("/pharmacy");
  }

  const merchant = await merchantBySlug(slug);
  if (!merchant) notFound();

  const inbox = await inboxForMerchant(merchant.id);
  const stats = await merchantStats(merchant.id);
  const orders = await listOrdersForMerchant(merchant.id);
  const toPack = await Promise.all(
    orders
      .filter((o) => o.status === "paid" || o.status === "packing")
      .map(async (order) => ({ order, items: await listOrderItems(order.id) })),
  );

  const openRequests = inbox.filter(
    (entry) => entry.request.status === "collecting" && !entry.hasOffer,
  );
  const answered = inbox.filter((entry) => entry.hasOffer);

  return (
    <div className="stack">
      <AutoRefresh seconds={12} />

      <header className="between">
        <div>
          <p className="eyebrow">Pharmacy dashboard</p>
          <h1>{merchant.name}</h1>
          <p className="lede mb-0">
            {merchant.address} · {merchant.city}
          </p>
        </div>
        <form action={toggleOnlineAction}>
          <input type="hidden" name="merchantSlug" value={merchant.slug} />
          <button className={`button ${merchant.online ? "ghost" : ""}`} type="submit">
            {merchant.online ? "Go offline" : "Go online"}
          </button>
        </form>
      </header>

      <div className="grid grid-3">
        <div className="stat">
          <div className="value">{stats.incoming}</div>
          <div className="label">Requests to answer</div>
        </div>
        <div className="stat">
          <div className="value">{stats.toPack}</div>
          <div className="label">Orders to pack</div>
        </div>
        <div className="stat">
          <div className="value">{stats.delivered}</div>
          <div className="label">Delivered</div>
        </div>
      </div>

      <section className="stack">
        <div className="between">
          <h2 className="mb-0">Incoming requests</h2>
          <span className="tiny muted">
            {merchant.online ? "You are receiving requests" : "Go online to receive requests"}
          </span>
        </div>

        {openRequests.length === 0 ? (
          <div className="empty">
            No requests waiting. They appear here the moment a patient sends a prescription and they
            are answered line by line.
          </div>
        ) : (
          openRequests.map((entry) => (
            <article className="card" key={entry.request.id}>
              <div className="card-head">
                <div>
                  <h3 className="mb-0">
                    Request {entry.request.id} · {entry.items.length} medicines
                  </h3>
                  <p className="tiny muted mb-0">
                    arrived {relativeTime(entry.request.createdAt)} · expires{" "}
                    {relativeTime(entry.request.expiresAt)}
                  </p>
                </div>
                <span className="badge warn">Needs your answer</span>
              </div>

              <div className="split">
                <div className="scan" style={{ maxHeight: 360 }}>
                  <img src={entry.prescription.imageUrl} alt="Patient prescription" />
                </div>

                <form action={submitOfferAction} className="stack">
                  <input type="hidden" name="requestId" value={entry.request.id} />
                  <input type="hidden" name="merchantSlug" value={merchant.slug} />

                  <p className="tiny muted mb-0">
                    Compare against the scan, then confirm what you have on the shelf.
                  </p>

                  {entry.items.map((item) => (
                    <div
                      className="card tight"
                      key={item.id}
                      style={{ background: "var(--panel-2)" }}
                    >
                      <input type="hidden" name="itemId" value={item.id} />
                      <div className="between">
                        <div>
                          <p className="small strong mb-0">
                            {item.name}
                            {item.strength ? ` ${item.strength}` : ""}
                          </p>
                          <p className="tiny muted mb-0">
                            {item.dosage ?? "dosage not stated"} · qty {item.quantity ?? "?"}
                          </p>
                        </div>
                        <label className="check">
                          <input type="checkbox" name={`available:${item.id}`} defaultChecked />
                          Have it
                        </label>
                      </div>
                      <div className="row mt-1">
                        <div className="field">
                          <label className="label" htmlFor={`qty-${item.id}`}>
                            Qty
                          </label>
                          <input
                            className="input qty-input"
                            id={`qty-${item.id}`}
                            name={`quantity:${item.id}`}
                            type="number"
                            min={1}
                            defaultValue={item.quantity ?? 1}
                          />
                        </div>
                        <div className="field">
                          <label className="label" htmlFor={`price-${item.id}`}>
                            Your price (₦ per unit)
                          </label>
                          <input
                            className="input price-input"
                            id={`price-${item.id}`}
                            name={`price:${item.id}`}
                            inputMode="numeric"
                            placeholder="0"
                            defaultValue={suggestedUnitPrice(item.name)}
                          />
                        </div>
                      </div>
                    </div>
                  ))}

                  <div className="field">
                    <label className="label" htmlFor={`note-${entry.request.id}`}>
                      Note for the patient (optional)
                    </label>
                    <input
                      className="input"
                      id={`note-${entry.request.id}`}
                      name="note"
                      placeholder="e.g. generic substitute available, same strength"
                    />
                  </div>

                  <button className="button block" type="submit">
                    Send my offer
                  </button>
                </form>
              </div>
            </article>
          ))
        )}
      </section>

      {answered.length > 0 && (
        <section className="card">
          <h2 className="mt-0">Offers you have sent</h2>
          <div className="row">
            {answered.map((entry) => (
              <span className="badge ok" key={entry.request.id}>
                {entry.request.id} · answered
              </span>
            ))}
          </div>
        </section>
      )}

      <section className="stack">
        <div className="between">
          <h2 className="mb-0">Orders to pack</h2>
          <span className="tiny muted">Paid orders only — do not pack unpaid ones</span>
        </div>

        {toPack.length === 0 ? (
          <div className="empty">Nothing to pack right now.</div>
        ) : (
          toPack.map(({ order, items }) => (
            <article className="card" key={order.id}>
              <div className="card-head">
                <div>
                  <h3 className="mb-0">Order {order.id}</h3>
                  <p className="tiny muted mb-0">
                    {orderStatusLabel(order.status)} · paid {naira(order.totalNgn)}
                  </p>
                </div>
                <span className="badge info">{items.length} items</span>
              </div>

              <ul className="small" style={{ margin: "0 0 12px", paddingLeft: 18 }}>
                {items.map((item) => (
                  <li key={item.id}>
                    {item.name}
                    {item.strength ? ` ${item.strength}` : ""} × {item.quantity} —{" "}
                    {naira(item.unitPriceNgn * item.quantity)}
                  </li>
                ))}
              </ul>

              <form action={advanceOrderAction}>
                <input type="hidden" name="orderId" value={order.id} />
                <input type="hidden" name="back" value={`/pharmacy/${merchant.slug}`} />
                <button className="button small" type="submit">
                  {order.status === "paid" ? "Start packing" : "Mark packed, call a rider"}
                </button>
              </form>
            </article>
          ))
        )}
      </section>

      <p className="tiny muted mb-0">
        <Link href="/pharmacy">← All stores</Link>
      </p>
    </div>
  );
}
