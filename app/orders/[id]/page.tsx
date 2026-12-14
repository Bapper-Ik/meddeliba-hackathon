import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { payOrderAction } from "@/lib/actions";
import { requireActor } from "@/lib/auth/guard";
import { naira, ORDER_STEPS, orderStatusLabel, relativeTime } from "@/lib/format";
import {
  getOrder,
  getPrescription,
  listOrderEvents,
  listOrderItems,
  merchantById,
} from "@/lib/store";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requireActor(["patient", "admin"], `/orders/${id}`);

  const order = await getOrder(id);
  if (!order) notFound();
  if (actor.role !== "admin" && order.patientId !== actor.sub) notFound();

  const merchant = await merchantById(order.merchantId);
  const items = await listOrderItems(order.id);
  const events = await listOrderEvents(order.id);
  const prescription = await getPrescription(order.prescriptionId);

  const currentStep = ORDER_STEPS.indexOf(order.status as (typeof ORDER_STEPS)[number]);
  const isDelivered = order.status === "delivered";
  const isCancelled = order.status === "cancelled";

  return (
    <div className="stack">
      {!isDelivered && !isCancelled && <AutoRefresh seconds={8} />}

      <header className="between">
        <div>
          <p className="eyebrow">Order {order.id}</p>
          <h1>{orderStatusLabel(order.status)}</h1>
          <p className="lede mb-0">
            {merchant ? `${merchant.name}, ${merchant.area}` : "Pharmacy"} · placed{" "}
            {relativeTime(order.createdAt)}
          </p>
        </div>
        <div className="row">
          <span className={`badge ${isDelivered ? "ok" : isCancelled ? "danger" : "info"}`}>
            <span className="dot" />
            {orderStatusLabel(order.status)}
          </span>
          {prescription && (
            <Link className="button ghost small" href={`/prescriptions/${prescription.id}`}>
              Prescription
            </Link>
          )}
        </div>
      </header>

      {!isCancelled && (
        <div className="rail" aria-label="Order progress">
          {ORDER_STEPS.map((step, index) => (
            <div
              key={step}
              className={`step ${index < currentStep ? "done" : ""} ${
                index === currentStep ? "current" : ""
              }`}
            >
              {orderStatusLabel(step)}
            </div>
          ))}
        </div>
      )}

      <div className="split">
        <section className="stack">
          <div className="card">
            <h2 className="mt-0">Your basket</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th className="num">Qty</th>
                    <th className="num">Unit</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="small strong">
                          {item.name}
                          {item.strength ? ` ${item.strength}` : ""}
                        </div>
                      </td>
                      <td className="num small">{item.quantity}</td>
                      <td className="num small">{naira(item.unitPriceNgn)}</td>
                      <td className="num small">{naira(item.unitPriceNgn * item.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card-foot stack" style={{ gap: 6 }}>
              <div className="between small">
                <span className="muted">Medicines</span>
                <span>{naira(order.itemsTotalNgn)}</span>
              </div>
              <div className="between small">
                <span className="muted">Delivery</span>
                <span>{naira(order.deliveryFeeNgn)}</span>
              </div>
              <div className="between strong">
                <span>Total</span>
                <span>{naira(order.totalNgn)}</span>
              </div>
            </div>
          </div>

          {order.status === "awaiting_payment" && actor.role === "patient" && (
            <div className="card">
              <h2 className="mt-0">Pay for your order</h2>
              <p className="small muted">
                This demo uses a simulated payment. In production this button hands off to Paystack
                and the order only moves forward once the charge succeeds.
              </p>
              <form action={payOrderAction}>
                <input type="hidden" name="orderId" value={order.id} />
                <button className="button block" type="submit">
                  Pay {naira(order.totalNgn)}
                </button>
              </form>
            </div>
          )}

          {order.status === "paid" && (
            <div className="notice">
              Payment received. The pharmacy has been told to pack your order — this page updates
              itself as it moves.
            </div>
          )}
        </section>

        <aside className="card">
          <h2 className="mt-0">What has happened</h2>
          <ul className="timeline">
            {events.map((event) => (
              <li key={event.id} className="done">
                <p className="small mb-0">{event.message}</p>
                <p className="when">
                  {orderStatusLabel(event.status)} · {relativeTime(event.createdAt)}
                </p>
              </li>
            ))}
          </ul>
          <div className="card-foot">
            <h3>Delivering to</h3>
            <p className="small muted mb-0">{merchant?.address ?? "Address on your account"}</p>
            <p className="tiny muted mt-1 mb-0">
              Rider and live tracking appear once a rider claims the package.
            </p>
          </div>
        </aside>
      </div>

      <p className="tiny muted mb-0">
        <Link href="/orders">← All my orders</Link>
      </p>
    </div>
  );
}
