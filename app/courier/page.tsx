import { redirect } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { advanceOrderAction, claimDeliveryAction } from "@/lib/actions";
import { requireRider } from "@/lib/auth/guard";
import { naira, orderStatusLabel, relativeTime } from "@/lib/format";
import {
  deliveriesForCourier,
  getDelivery,
  listAvailablePackages,
  merchantById,
} from "@/lib/store";
import { Badge, statusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Stat } from "@/components/ui/stat";
import { IconBike, IconMapPin, IconPackage, IconStore } from "@/components/ui/icons";

// Reads live demo state on every request; prerendering would freeze it.
export const dynamic = "force-dynamic";

export const metadata = { title: "Deliveries" };

const NEXT_ACTION: Record<string, string> = {
  assigned: "Picked up",
  picked_up: "Start delivery",
  delivering: "Mark delivered",
};

export default async function CourierPage() {
  const actor = await requireRider("/courier");
  if (!actor.courierId) redirect("/forbidden");

  const packages = await listAvailablePackages();
  const deliveries = (await deliveriesForCourier(actor.courierId)).filter(
    (order) =>
      order.status === "assigned" || order.status === "picked_up" || order.status === "delivering",
  );

  // Precompute the per-row lookups; every one is an async round trip.
  const jobs = await Promise.all(
    deliveries.map(async (order) => ({
      order,
      merchant: await merchantById(order.merchantId),
      delivery: await getDelivery(order.id),
    })),
  );

  return (
    <div className="flex flex-col gap-6">
      <AutoRefresh seconds={10} />

      <PageHeader
        eyebrow="For riders"
        title="Deliveries"
        description="Packages appear here the moment a pharmacy marks an order packed. Claim one, collect it, and update the patient's timeline as you go."
        actions={
          <Badge tone="neutral">
            <IconBike className="size-3.5" />
            {actor.name}
          </Badge>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Stat
          label="Packages waiting"
          value={packages.length}
          tone={packages.length > 0 ? "brand" : "neutral"}
          icon={<IconPackage className="size-4" />}
        />
        <Stat
          label="Your active deliveries"
          value={jobs.length}
          tone={jobs.length > 0 ? "brand" : "neutral"}
          icon={<IconBike className="size-4" />}
        />
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-ink">Available packages</h2>
          <span className="text-[11.5px] text-ink-muted">
            {packages.length} waiting for a rider
          </span>
        </div>

        {packages.length === 0 ? (
          <EmptyState
            icon={<IconPackage className="size-5" />}
            title="No packages ready yet"
            description="They show up once a pharmacy finishes packing a paid order."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {packages.map((pkg) => (
              <Card key={pkg.order.id}>
                <CardHeader>
                  <div className="min-w-0">
                    <CardTitle className="truncate">{pkg.merchant.name}</CardTitle>
                    <p className="mt-1 flex items-center gap-1 text-[11.5px] text-ink-muted">
                      <IconMapPin className="size-3.5 shrink-0" />
                      {pkg.merchant.address}
                    </p>
                  </div>
                  <Badge tone="info">{pkg.itemCount} items</Badge>
                </CardHeader>
                <CardBody className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">Order {pkg.order.id}</Badge>
                  <Badge tone="neutral">{naira(pkg.order.totalNgn)}</Badge>
                  <span className="text-[11.5px] text-ink-soft">
                    packed {relativeTime(pkg.order.createdAt)}
                  </span>
                </CardBody>
                <CardFooter>
                  <span className="text-[11.5px] text-ink-soft">Collect from the counter</span>
                  <form action={claimDeliveryAction}>
                    <input type="hidden" name="orderId" value={pkg.order.id} />
                    <Button type="submit" size="sm">
                      Claim this package
                    </Button>
                  </form>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-ink">Your active deliveries</h2>
          <span className="text-[11.5px] text-ink-muted">
            Update each step so the patient can follow along
          </span>
        </div>

        {jobs.length === 0 ? (
          <EmptyState
            icon={<IconStore className="size-5" />}
            title="Nothing claimed yet"
            description="Pick a package above and it will move here."
          />
        ) : (
          <div className="flex flex-col gap-3">
            {jobs.map(({ order, merchant, delivery }) => (
              <Card key={order.id}>
                <CardHeader>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle>
                        {orderStatusLabel(order.status)} · {order.id}
                      </CardTitle>
                      <Badge tone={statusTone(order.status)} dot>
                        {orderStatusLabel(order.status)}
                      </Badge>
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-[12px] text-ink-muted">
                      <IconMapPin className="size-3.5 shrink-0" />
                      Collect from {merchant?.name ?? "pharmacy"} — {merchant?.address}
                    </p>
                    {delivery?.claimedAt && (
                      <p className="mt-0.5 text-[11.5px] text-ink-soft">
                        claimed {relativeTime(delivery.claimedAt)}
                      </p>
                    )}
                  </div>
                </CardHeader>
                <CardBody className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-[12px] text-ink-muted">
                    <span
                      className={`size-2 rounded-full ${
                        order.status === "assigned"
                          ? "bg-brand-600"
                          : order.status === "picked_up"
                            ? "bg-info-700"
                            : "bg-brand-600"
                      }`}
                    />
                    {order.status === "assigned"
                      ? "Package is on the pharmacy counter."
                      : order.status === "picked_up"
                        ? "Collected — start the ride when you leave."
                        : "On the way to the patient."}
                  </div>
                  <form action={advanceOrderAction}>
                    <input type="hidden" name="orderId" value={order.id} />
                    <input type="hidden" name="back" value="/courier" />
                    <Button type="submit" size="md">
                      {NEXT_ACTION[order.status] ?? "Advance"}
                    </Button>
                  </form>
                </CardBody>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
