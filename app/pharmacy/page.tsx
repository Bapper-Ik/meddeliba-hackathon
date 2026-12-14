import Link from "next/link";
import { redirect } from "next/navigation";
import { toggleOnlineAction } from "@/lib/actions";
import { requirePharmacy } from "@/lib/auth/guard";
import { inboxForMerchant, listMerchants, listOrdersForMerchant } from "@/lib/store";

// Reads live demo state on every request; prerendering would freeze it.
export const dynamic = "force-dynamic";

export default async function PharmacyIndexPage() {
  const actor = await requirePharmacy("/pharmacy");

  // Staff belong to one store. Administration gets the network view.
  if (actor.role === "pharmacy" && actor.merchantSlug) {
    redirect(`/pharmacy/${actor.merchantSlug}`);
  }

  const merchants = await listMerchants();
  const cards = await Promise.all(
    merchants.map(async (merchant) => {
      const inbox = await inboxForMerchant(merchant.id);
      const orders = await listOrdersForMerchant(merchant.id);
      return {
        merchant,
        waiting: inbox.filter((e) => !e.hasOffer && e.request.status === "collecting").length,
        toPack: orders.filter((o) => o.status === "paid" || o.status === "packing").length,
        orderCount: orders.length,
      };
    }),
  );

  return (
    <div className="stack">
      <header>
        <p className="eyebrow">For pharmacies</p>
        <h1>Your store</h1>
        <p className="lede">
          Pharmacies do not keep a stock catalogue here. Go online when you are behind the counter,
          answer the requests that arrive, and pack the orders you win.
        </p>
      </header>

      <div className="notice">
        <strong>Demo:</strong> pick any store below to act as its pharmacist. In production each
        store is tied to its own account.
      </div>

      <div className="grid grid-2">
        {cards.map(({ merchant, waiting, toPack, orderCount }) => {
          return (
            <article className="card" key={merchant.id}>
              <div className="card-head">
                <div>
                  <h2 className="mb-0">{merchant.name}</h2>
                  <p className="tiny muted mb-0">
                    {merchant.address} · {merchant.opens}–{merchant.closes}
                  </p>
                </div>
                <span className={`badge ${merchant.online ? "ok" : "danger"}`}>
                  <span className="dot" />
                  {merchant.online ? "Online" : "Offline"}
                </span>
              </div>

              <div className="row" style={{ gap: 8 }}>
                <span className={`badge ${waiting > 0 ? "warn" : ""}`}>{waiting} to answer</span>
                <span className="badge">{toPack} to pack</span>
                <span className="badge">{orderCount} orders</span>
              </div>

              <div className="card-foot between">
                <form action={toggleOnlineAction}>
                  <input type="hidden" name="merchantSlug" value={merchant.slug} />
                  <button className="button ghost small" type="submit">
                    {merchant.online ? "Go offline" : "Go online"}
                  </button>
                </form>
                <Link className="button small" href={`/pharmacy/${merchant.slug}`}>
                  Open dashboard
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
