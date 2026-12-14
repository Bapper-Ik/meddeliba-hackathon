import Link from "next/link";
import { requireActor } from "@/lib/auth/guard";
import { listCouriers, listMerchants, merchantStats } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function OperationsPage() {
  await requireActor(["admin"], "/ops");

  const merchants = await listMerchants();
  const couriers = await listCouriers();
  const rows = await Promise.all(
    merchants.map(async (merchant) => ({
      merchant,
      stats: await merchantStats(merchant.id),
    })),
  );

  const online = merchants.filter((merchant) => merchant.online).length;

  return (
    <div className="stack">
      <header>
        <p className="eyebrow">Operations</p>
        <h1>Network overview</h1>
        <p className="lede">
          A read-only view of the supply side. Store staff see only their own dashboard; this page
          exists so an operator can spot a store that has gone dark or is sitting on paid orders.
        </p>
      </header>

      <div className="grid grid-3">
        <div className="stat">
          <div className="value">{merchants.length}</div>
          <div className="label">Pharmacies</div>
        </div>
        <div className="stat">
          <div className="value">{online}</div>
          <div className="label">Online now</div>
        </div>
        <div className="stat">
          <div className="value">{couriers.length}</div>
          <div className="label">Riders</div>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Pharmacy</th>
              <th>Status</th>
              <th className="num">To answer</th>
              <th className="num">To pack</th>
              <th className="num">Delivered</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ merchant, stats }) => (
              <tr key={merchant.id}>
                <td>
                  <div className="small strong">{merchant.name}</div>
                  <div className="tiny muted">{merchant.area}</div>
                </td>
                <td>
                  <span className={`badge ${merchant.online ? "ok" : "danger"}`}>
                    <span className="dot" />
                    {merchant.online ? "Online" : "Offline"}
                  </span>
                </td>
                <td className="num small">{stats.incoming}</td>
                <td className="num small">{stats.toPack}</td>
                <td className="num small">{stats.delivered}</td>
                <td className="num">
                  <Link className="button ghost small" href={`/pharmacy/${merchant.slug}`}>
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
