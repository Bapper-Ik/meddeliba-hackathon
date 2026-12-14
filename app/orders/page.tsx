import Link from "next/link";
import { requirePatient } from "@/lib/auth/guard";
import { naira, orderStatusLabel, relativeTime } from "@/lib/format";
import { listOrderItems, listOrdersForPatient, merchantById } from "@/lib/store";

// Reads live demo state on every request; prerendering would freeze it.
export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const actor = await requirePatient("/orders");
  const orders = await listOrdersForPatient(actor.sub);
  const rows = await Promise.all(
    orders.map(async (order) => ({
      order,
      merchant: await merchantById(order.merchantId),
      itemCount: (await listOrderItems(order.id)).length,
    })),
  );

  return (
    <div className="stack">
      <header>
        <p className="eyebrow">Your account</p>
        <h1>My orders</h1>
        <p className="lede">
          Everything you have ordered through medDeliba, newest first. Open an order to follow it in
          real time.
        </p>
      </header>

      {orders.length === 0 ? (
        <div className="empty">
          <p className="mb-0">No orders yet.</p>
          <p className="small mt-1 mb-0">
            <Link className="button small mt-2" href="/prescriptions/new">
              Upload a prescription
            </Link>
          </p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Pharmacy</th>
                <th>Items</th>
                <th>Status</th>
                <th className="num">Total</th>
                <th>Placed</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ order, merchant, itemCount }) => {
                return (
                  <tr key={order.id}>
                    <td className="mono tiny">{order.id}</td>
                    <td className="small">
                      {merchant?.name ?? "—"}
                      <div className="tiny muted">{merchant?.area}</div>
                    </td>
                    <td className="small">{itemCount}</td>
                    <td>
                      <span
                        className={`badge ${
                          order.status === "delivered"
                            ? "ok"
                            : order.status === "cancelled"
                              ? "danger"
                              : order.status === "awaiting_payment"
                                ? "warn"
                                : "info"
                        }`}
                      >
                        {orderStatusLabel(order.status)}
                      </span>
                    </td>
                    <td className="num small">{naira(order.totalNgn)}</td>
                    <td className="tiny muted nowrap">{relativeTime(order.createdAt)}</td>
                    <td className="num">
                      <Link className="button ghost small" href={`/orders/${order.id}`}>
                        Open
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
