import Link from "next/link";
import { redirect } from "next/navigation";
import { toggleOnlineAction } from "@/lib/actions";
import { requirePharmacy } from "@/lib/auth/guard";
import { inboxForMerchant, listMerchants, listOrdersForMerchant } from "@/lib/store";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, CardBody, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { IconClock, IconMapPin, IconStore } from "@/components/ui/icons";

// Reads live demo state on every request; prerendering would freeze it.
export const dynamic = "force-dynamic";

export const metadata = { title: "Pharmacies" };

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

  const online = merchants.filter((merchant) => merchant.online).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="For pharmacies"
        title="Your network"
        description="Pharmacies do not keep a stock catalogue here. Go online when you are behind the counter, answer the requests that arrive, and pack the orders you win."
        actions={
          <Badge tone="success" dot>
            {online} of {merchants.length} online
          </Badge>
        }
      />

      <Alert tone="info" title="Demo directory">
        Pick any store below to act as its pharmacist. In production each store is tied to its own
        staff account.
      </Alert>

      <div className="grid gap-4 sm:grid-cols-2">
        {cards.map(({ merchant, waiting, toPack, orderCount }) => (
          <Card key={merchant.id}>
            <CardHeader>
              <div className="min-w-0">
                <CardTitle className="truncate">{merchant.name}</CardTitle>
                <p className="mt-1 flex items-center gap-1 text-[11.5px] text-ink-muted">
                  <IconMapPin className="size-3.5 shrink-0" />
                  {merchant.area} · {merchant.opens}–{merchant.closes}
                </p>
              </div>
              <Badge tone={merchant.online ? "success" : "neutral"} dot>
                {merchant.online ? "Online" : "Offline"}
              </Badge>
            </CardHeader>

            <CardBody className="flex flex-wrap gap-2">
              <Badge tone={waiting > 0 ? "warning" : "neutral"}>
                <IconClock className="size-3" />
                {waiting} to answer
              </Badge>
              <Badge tone={toPack > 0 ? "brand" : "neutral"}>{toPack} to pack</Badge>
              <Badge tone="neutral">
                <IconStore className="size-3" />
                {orderCount} orders
              </Badge>
            </CardBody>

            <CardFooter>
              <form action={toggleOnlineAction}>
                <input type="hidden" name="merchantSlug" value={merchant.slug} />
                <Button type="submit" variant="ghost" size="sm">
                  {merchant.online ? "Go offline" : "Go online"}
                </Button>
              </form>
              <Link
                href={`/pharmacy/${merchant.slug}`}
                className={buttonStyles({ variant: "secondary", size: "sm" })}
              >
                Open dashboard
              </Link>
            </CardFooter>
          </Card>
        ))}
      </div>
    </div>
  );
}
