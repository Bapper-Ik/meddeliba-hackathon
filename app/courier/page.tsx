import Link from "next/link";
import { AutoRefresh } from "@/components/AutoRefresh";
import { advanceOrderAction, claimDeliveryAction } from "@/lib/actions";
import { naira, orderStatusLabel, relativeTime } from "@/lib/format";
import {
  deliveriesForCourier,
  getDelivery,
  listAvailablePackages,
  listCouriers,
  merchantById,
} from "@/lib/store";

// Reads live demo state on every request; prerendering would freeze it.
export const dynamic = "force-dynamic";

export default async function CourierPage() {
  const packages = await listAvailablePackages();
  const couriers = (await listCouriers()).filter((c) => c.online);

  // Precompute each rider's active jobs: the per-row lookups are async now.
  const jobsByCourier = (
    await Promise.all(
      couriers.map(async (courier) => {
        const deliveries = (await deliveriesForCourier(courier.id)).filter(
          (order) =>
            order.status === "assigned" ||
            order.status === "picked_up" ||
            order.status === "delivering",
        );
        const jobs = await Promise.all(
          deliveries.map(async (order) => ({
            order,
            merchant: await merchantById(order.merchantId),
            delivery: await getDelivery(order.id),
          })),
        );
        return { courier, jobs };
      }),
    )
  ).filter((entry) => entry.jobs.length > 0);

  return (
    <div className="stack">
      <AutoRefresh seconds={10} />

      <header>
        <p className="eyebrow">For riders</p>
        <h1>Deliveries</h1>
        <p className="lede">
          Packages appear here the moment a pharmacy marks an order packed. Claim one, collect
          it, and update the patient's timeline as you go.
        </p>
      </header>

      <section className="stack">
        <div className="between">
          <h2 className="mb-0">Available packages</h2>
          <span className="badge">{packages.length} waiting</span>
        </div>

        {packages.length === 0 ? (
          <div className="empty">
            No packages ready yet. They show up once a pharmacy finishes packing a paid order.
          </div>
        ) : (
          packages.map((pkg) => (
            <article className="card" key={pkg.order.id}>
              <div className="card-head">
                <div>
                  <h3 className="mb-0">{pkg.merchant.name}</h3>
                  <p className="tiny muted mb-0">{pkg.merchant.address}</p>
                </div>
                <span className="badge info">{pkg.itemCount} items</span>
              </div>
              <div className="row">
                <span className="badge">Order {pkg.order.id}</span>
                <span className="badge">{naira(pkg.order.totalNgn)}</span>
                <span className="tiny muted">
                  packed {relativeTime(pkg.order.createdAt)}
                </span>
              </div>
              <div className="card-foot row">
                {couriers.map((courier) => (
                  <form action={claimDeliveryAction} key={courier.id}>
                    <input type="hidden" name="orderId" value={pkg.order.id} />
                    <input type="hidden" name="courierSlug" value={courier.slug} />
                    <button className="button small" type="submit">
                      Claim as {courier.name}
                    </button>
                  </form>
                ))}
              </div>
            </article>
          ))
        )}
      </section>

      {jobsByCourier.map(({ courier, jobs }) => {
        return (
          <section className="card" key={courier.id}>
            <h2 className="mt-0">
              {courier.name}
              <span className="tiny muted" style={{ fontWeight: 400 }}>
                {" "}
                · {courier.vehicle}
              </span>
            </h2>
            <div className="stack">
              {jobs.map(({ order, merchant, delivery }) => {
                return (
                  <div key={order.id} className="card tight" style={{ background: "var(--panel-2)" }}>
                    <div className="between">
                      <div>
                        <p className="small strong mb-0">
                          {orderStatusLabel(order.status)} · {order.id}
                        </p>
                        <p className="tiny muted mb-0">
                          Collect from {merchant?.name ?? "pharmacy"} — {merchant?.address}
                        </p>
                        {delivery?.claimedAt && (
                          <p className="tiny muted mb-0">
                            claimed {relativeTime(delivery.claimedAt)}
                          </p>
                        )}
                      </div>
                      <form action={advanceOrderAction}>
                        <input type="hidden" name="orderId" value={order.id} />
                        <input type="hidden" name="actor" value="courier" />
                        <input type="hidden" name="back" value="/courier" />
                        <button className="button small" type="submit">
                          {order.status === "assigned"
                            ? "Picked up"
                            : order.status === "picked_up"
                              ? "Start delivery"
                              : "Mark delivered"}
                        </button>
                      </form>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <p className="tiny muted mb-0">
        <Link href="/">← Back to the patient view</Link>
      </p>
    </div>
  );
}
