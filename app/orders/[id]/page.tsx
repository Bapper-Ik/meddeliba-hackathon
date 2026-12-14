import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { payOrderAction } from "@/lib/actions";
import { requireActor } from "@/lib/auth/guard";
import { naira, orderStatusLabel, relativeTime } from "@/lib/format";
import {
  getOrder,
  getPrescription,
  listOrderEvents,
  listOrderItems,
  merchantById,
} from "@/lib/store";
import { Badge, statusTone } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, CardBody, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { OrderStepper } from "@/components/ui/order-stepper";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TD, TH, THead, TR } from "@/components/ui/table";
import { IconMapPin, IconWallet } from "@/components/ui/icons";

export const metadata = { title: "Order" };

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

  const isDelivered = order.status === "delivered";
  const isCancelled = order.status === "cancelled";

  return (
    <div className="flex flex-col gap-6">
      {!isDelivered && !isCancelled && <AutoRefresh seconds={8} />}

      <PageHeader
        eyebrow={`Order ${order.id}`}
        title={orderStatusLabel(order.status)}
        description={
          <>
            {merchant ? `${merchant.name}, ${merchant.area}` : "Pharmacy"} · placed{" "}
            {relativeTime(order.createdAt)}
          </>
        }
        actions={
          <>
            <Badge tone={statusTone(order.status)} dot>
              {orderStatusLabel(order.status)}
            </Badge>
            {prescription && (
              <Link
                href={`/prescriptions/${prescription.id}`}
                className={buttonStyles({ variant: "secondary", size: "sm" })}
              >
                Prescription
              </Link>
            )}
          </>
        }
      />

      {!isCancelled && <OrderStepper status={order.status} />}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Your basket</CardTitle>
                <p className="mt-0.5 text-[12px] text-ink-muted">
                  Only the lines this pharmacy confirmed.
                </p>
              </div>
              <Badge tone="neutral">{items.length} items</Badge>
            </CardHeader>

            <Table>
              <THead>
                <tr>
                  <TH>Medicine</TH>
                  <TH className="text-right">Qty</TH>
                  <TH className="text-right">Unit</TH>
                  <TH className="text-right">Total</TH>
                </tr>
              </THead>
              <tbody>
                {items.map((item) => (
                  <TR key={item.id}>
                    <TD>
                      <div className="text-[13px] font-medium text-ink">
                        {item.name}
                        {item.strength ? ` ${item.strength}` : ""}
                      </div>
                    </TD>
                    <TD className="text-right text-[13px] tabular-nums">{item.quantity}</TD>
                    <TD className="text-right text-[13px] text-ink-muted tabular-nums">
                      {naira(item.unitPriceNgn)}
                    </TD>
                    <TD className="text-right text-[13px] font-medium tabular-nums">
                      {naira(item.unitPriceNgn * item.quantity)}
                    </TD>
                  </TR>
                ))}
              </tbody>
            </Table>

            <CardFooter className="block">
              <div className="ml-auto w-full max-w-xs space-y-1.5">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-ink-muted">Medicines</span>
                  <span className="tabular-nums">{naira(order.itemsTotalNgn)}</span>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-ink-muted">Delivery</span>
                  <span className="tabular-nums">{naira(order.deliveryFeeNgn)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-line pt-2 text-sm font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums">{naira(order.totalNgn)}</span>
                </div>
              </div>
            </CardFooter>
          </Card>

          {order.status === "awaiting_payment" && actor.role === "patient" && (
            <Card>
              <CardBody className="space-y-4">
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                    <IconWallet className="size-[18px]" />
                  </span>
                  <div>
                    <h2 className="text-base font-semibold text-ink">Pay for your order</h2>
                    <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">
                      This demo uses a simulated payment. In production this button hands off to
                      Paystack, and the order only moves forward once the charge succeeds.
                    </p>
                  </div>
                </div>
                <form action={payOrderAction}>
                  <input type="hidden" name="orderId" value={order.id} />
                  <Button type="submit" size="lg" className="w-full">
                    Pay {naira(order.totalNgn)}
                  </Button>
                </form>
                <p className="text-center text-[11px] text-ink-soft">
                  Payment reference {order.paymentRef ?? "will be issued on success"}
                </p>
              </CardBody>
            </Card>
          )}

          {order.status === "paid" && (
            <Alert tone="success" title="Payment received">
              The pharmacy has been told to pack your order. This page updates itself as it moves.
            </Alert>
          )}

          {order.status === "ready_for_pickup" && (
            <Alert tone="info" title="Waiting for a rider">
              The pharmacy has packed your order. Nearby riders can now see and claim the package.
            </Alert>
          )}
        </div>

        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader>
              <CardTitle>What has happened</CardTitle>
              <span className="text-[11px] text-ink-soft">{events.length} events</span>
            </CardHeader>
            <CardBody>
              {events.length === 0 ? (
                <p className="text-[13px] text-ink-muted">No events recorded yet.</p>
              ) : (
                <ol className="relative space-y-4 border-l border-line pl-5">
                  {[...events].reverse().map((event, index) => (
                    <li key={event.id} className="relative">
                      <span
                        aria-hidden="true"
                        className={`absolute top-1 -left-[27px] size-2.5 rounded-full ring-4 ring-surface ${
                          index === 0 ? "bg-brand-600" : "bg-line-strong"
                        }`}
                      />
                      <p className="text-[13px] leading-relaxed text-ink">{event.message}</p>
                      <p className="mt-0.5 text-[11px] text-ink-soft">
                        {orderStatusLabel(event.status)} · {relativeTime(event.createdAt)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Delivery</CardTitle>
              <IconMapPin className="size-4 text-ink-soft" />
            </CardHeader>
            <CardBody>
              <p className="text-[13px] font-medium text-ink">{merchant?.name ?? "Pharmacy"}</p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-muted">
                {merchant?.address ?? "Address on your account"}
              </p>
              <p className="mt-3 text-[11.5px] leading-relaxed text-ink-soft">
                {order.status === "delivered"
                  ? "Delivered to the address on your account. Keep the packaging until you have finished the course."
                  : order.status === "assigned" ||
                      order.status === "picked_up" ||
                      order.status === "delivering"
                    ? "A rider has this package. Follow the timeline above for live status."
                    : "Rider and live tracking appear once a rider claims the package."}
              </p>
            </CardBody>
          </Card>
        </div>
      </div>

      <div>
        <Link
          href="/orders"
          className="text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
        >
          ← All my orders
        </Link>
      </div>
    </div>
  );
}
