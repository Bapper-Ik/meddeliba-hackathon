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

export default function CourierPage() {
  const packages = listAvailablePackages();
  const couriers = listCouriers().filter((c) => c.online);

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

      {couriers.map((courier) => {
        const deliveries = deliveriesForCourier(courier.id).filter(
          (order) =>
            order.status === "assigned" ||
            order.status === "picked_up" ||
            order.status === "delivering",
        );
        if (deliveries.length === 0) return null;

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
              {deliveries.map((order) => {
                const merchant = merchantById(order.merchantId);
                const delivery = getDelivery(order.id);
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
