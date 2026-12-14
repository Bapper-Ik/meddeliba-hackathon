import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { requirePharmacy } from "@/lib/auth/guard";
import { advanceOrderAction, submitOfferAction, toggleOnlineAction } from "@/lib/actions";
import { naira, orderStatusLabel, relativeTime, timeLeft } from "@/lib/format";
import { suggestedUnitPrice } from "@/lib/offers";
import {
  inboxForMerchant,
  listOrderItems,
  listOrdersForMerchant,
  merchantBySlug,
  merchantStats,
} from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Label } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Stat } from "@/components/ui/stat";
import { IconCheck, IconClipboard, IconPackage, IconPill, IconStore } from "@/components/ui/icons";

export const metadata = { title: "Pharmacy dashboard" };

export default async function PharmacyDashboardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const actor = await requirePharmacy(`/pharmacy/${slug}`);

  // Staff may only open their own store; administration may inspect any.
  if (actor.role !== "admin" && actor.merchantSlug !== slug) redirect("/pharmacy");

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
    <div className="flex flex-col gap-6">
      <AutoRefresh seconds={12} />

      <PageHeader
        eyebrow="Pharmacy dashboard"
        title={merchant.name}
        description={`${merchant.address} · ${merchant.city} · open ${merchant.opens}–${merchant.closes}`}
        actions={
          <>
            <Badge tone={merchant.online ? "success" : "neutral"} dot>
              {merchant.online ? "Online" : "Offline"}
            </Badge>
            <form action={toggleOnlineAction}>
              <input type="hidden" name="merchantSlug" value={merchant.slug} />
              <Button type="submit" variant={merchant.online ? "secondary" : "primary"} size="md">
                {merchant.online ? "Go offline" : "Go online"}
              </Button>
            </form>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          label="Requests to answer"
          value={stats.incoming}
          tone={stats.incoming > 0 ? "warning" : "neutral"}
          icon={<IconClipboard className="size-4" />}
        />
        <Stat
          label="Orders to pack"
          value={stats.toPack}
          tone={stats.toPack > 0 ? "brand" : "neutral"}
          icon={<IconPackage className="size-4" />}
        />
        <Stat label="Delivered" value={stats.delivered} icon={<IconCheck className="size-4" />} />
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-ink">Incoming requests</h2>
          <span className="text-[11.5px] text-ink-muted">
            {merchant.online ? "You are receiving requests" : "Go online to receive requests"}
          </span>
        </div>

        {openRequests.length === 0 ? (
          <EmptyState
            icon={<IconStore className="size-5" />}
            title="No requests waiting"
            description="They appear here the moment a patient sends a prescription, and are answered line by line."
          />
        ) : (
          openRequests.map((entry) => (
            <Card key={entry.request.id}>
              <CardHeader>
                <div>
                  <CardTitle>
                    Request {entry.request.id} · {entry.items.length} medicines
                  </CardTitle>
                  <p className="mt-0.5 text-[12px] text-ink-muted">
                    arrived {relativeTime(entry.request.createdAt)} ·{" "}
                    {timeLeft(entry.request.expiresAt)} to answer
                  </p>
                </div>
                <Badge tone="warning" dot>
                  Needs your answer
                </Badge>
              </CardHeader>

              <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                <div className="lg:sticky lg:top-6 lg:self-start">
                  <div className="overflow-hidden rounded-xl border border-line bg-surface-muted">
                    <img
                      src={entry.prescription.imageUrl}
                      alt="Patient prescription"
                      className="mx-auto max-h-[360px] w-full bg-white object-contain"
                    />
                  </div>
                  <p className="mt-2 text-[11.5px] leading-relaxed text-ink-soft">
                    Original scan — compare it with the extracted lines before you answer.
                  </p>
                </div>

                <form action={submitOfferAction} className="flex flex-col gap-3">
                  <input type="hidden" name="requestId" value={entry.request.id} />
                  <input type="hidden" name="merchantSlug" value={merchant.slug} />

                  <p className="text-[12px] text-ink-muted">
                    Confirm what you have on the shelf and set your unit price.
                  </p>

                  {entry.items.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-line bg-surface-muted p-3.5"
                    >
                      <input type="hidden" name="itemId" value={item.id} />
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-[13px] font-semibold text-ink">
                            {item.name}
                            {item.strength ? ` ${item.strength}` : ""}
                          </p>
                          <p className="mt-0.5 text-[11.5px] text-ink-muted">
                            {item.dosage ?? "dosage not stated"} · qty {item.quantity ?? "?"}
                          </p>
                        </div>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1 text-[12px] font-medium text-ink shadow-sm">
                          <input
                            type="checkbox"
                            name={`available:${item.id}`}
                            defaultChecked
                            className="size-3.5 accent-brand-600"
                          />
                          Have it
                        </label>
                      </div>
                      <div className="mt-3 grid grid-cols-[96px_minmax(0,1fr)] gap-3">
                        <Field>
                          <Label htmlFor={`qty-${item.id}`}>Qty</Label>
                          <Input
                            id={`qty-${item.id}`}
                            name={`quantity:${item.id}`}
                            type="number"
                            min={1}
                            defaultValue={item.quantity ?? 1}
                            className="tabular-nums"
                          />
                        </Field>
                        <Field>
                          <Label htmlFor={`price-${item.id}`}>Your price (₦ per unit)</Label>
                          <Input
                            id={`price-${item.id}`}
                            name={`price:${item.id}`}
                            inputMode="numeric"
                            placeholder="0"
                            defaultValue={suggestedUnitPrice(item.name)}
                            className="tabular-nums"
                          />
                        </Field>
                      </div>
                    </div>
                  ))}

                  <Field>
                    <Label htmlFor={`note-${entry.request.id}`}>
                      Note for the patient (optional)
                    </Label>
                    <Input
                      id={`note-${entry.request.id}`}
                      name="note"
                      placeholder="e.g. generic substitute available, same strength"
                    />
                  </Field>

                  <Button type="submit" size="lg" className="w-full">
                    Send my offer
                  </Button>
                </form>
              </div>
            </Card>
          ))
        )}
      </section>

      {answered.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Offers you have sent</CardTitle>
            <Badge tone="neutral">{answered.length}</Badge>
          </CardHeader>
          <CardBody className="flex flex-wrap gap-2">
            {answered.map((entry) => (
              <Badge tone="success" key={entry.request.id} dot>
                {entry.request.id} · answered
              </Badge>
            ))}
          </CardBody>
        </Card>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-ink">Orders to pack</h2>
          <span className="text-[11.5px] text-ink-muted">
            Paid orders only — never pack an unpaid one
          </span>
        </div>

        {toPack.length === 0 ? (
          <EmptyState
            icon={<IconPackage className="size-5" />}
            title="Nothing to pack right now"
            description="Paid orders appear here with the exact lines the patient chose."
          />
        ) : (
          toPack.map(({ order, items }) => (
            <Card key={order.id}>
              <CardHeader>
                <div>
                  <CardTitle>Order {order.id}</CardTitle>
                  <p className="mt-0.5 text-[12px] text-ink-muted">
                    {orderStatusLabel(order.status)} · paid {naira(order.totalNgn)}
                  </p>
                </div>
                <Badge tone="info">{items.length} items</Badge>
              </CardHeader>
              <CardBody>
                <ul className="divide-y divide-line rounded-lg border border-line">
                  {items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-[12.5px]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <IconPill className="size-3.5 shrink-0 text-ink-soft" />
                        <span className="truncate font-medium text-ink">
                          {item.name}
                          {item.strength ? ` ${item.strength}` : ""}
                        </span>
                        <span className="text-ink-muted">× {item.quantity}</span>
                      </span>
                      <span className="shrink-0 font-medium tabular-nums">
                        {naira(item.unitPriceNgn * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardBody>
              <CardFooter>
                <span className="text-[11.5px] text-ink-soft">
                  Packed orders become visible to riders immediately.
                </span>
                <form action={advanceOrderAction}>
                  <input type="hidden" name="orderId" value={order.id} />
                  <input type="hidden" name="back" value={`/pharmacy/${merchant.slug}`} />
                  <Button type="submit" size="sm">
                    {order.status === "paid" ? "Start packing" : "Mark packed, call a rider"}
                  </Button>
                </form>
              </CardFooter>
            </Card>
          ))
        )}
      </section>

      {actor.role === "admin" && (
        <div>
          <Link
            href="/pharmacy"
            className="text-[12.5px] font-medium text-ink-muted transition-colors hover:text-ink"
          >
            ← All stores
          </Link>
        </div>
      )}
    </div>
  );
}
