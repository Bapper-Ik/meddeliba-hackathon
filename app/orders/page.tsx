import Link from "next/link";
import { requirePatient } from "@/lib/auth/guard";
import { naira, orderStatusLabel, relativeTime } from "@/lib/format";
import { listOrderItems, listOrdersForPatient, merchantById } from "@/lib/store";
import { PageHeader } from "@/components/ui/page-header";
import { Stat } from "@/components/ui/stat";
import { Badge, statusTone } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonStyles } from "@/components/ui/button";
import { Table, TD, TH, THead, TR, TableWrap } from "@/components/ui/table";
import { IconClipboard, IconPackage, IconStore, IconUpload } from "@/components/ui/icons";

// Reads live demo state on every request; prerendering would freeze it.
export const dynamic = "force-dynamic";

export const metadata = { title: "My orders" };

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

  const delivered = orders.filter((order) => order.status === "delivered").length;
  const active = orders.filter(
    (order) => order.status !== "delivered" && order.status !== "cancelled",
  ).length;
  const spend = orders
    .filter((order) => order.status !== "cancelled")
    .reduce((total, order) => total + order.totalNgn, 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Your account"
        title="My orders"
        description="Everything you have ordered through medDeliba, newest first. Open an order to follow it in real time."
        actions={
          <Link href="/prescriptions/new" className={buttonStyles({ size: "md" })}>
            <IconUpload className="size-4" />
            New prescription
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Active orders" value={active} icon={<IconPackage className="size-4" />} />
        <Stat
          label="Delivered"
          value={delivered}
          tone="brand"
          icon={<IconClipboard className="size-4" />}
        />
        <Stat label="Total spend" value={naira(spend)} icon={<IconStore className="size-4" />} />
      </div>

      {orders.length === 0 ? (
        <EmptyState
          icon={<IconClipboard className="size-5" />}
          title="No orders yet"
          description="Upload a prescription and nearby pharmacies will tell you what they have and what it costs."
          action={
            <Link href="/prescriptions/new" className={buttonStyles({ size: "md" })}>
              <IconUpload className="size-4" />
              Upload a prescription
            </Link>
          }
        />
      ) : (
        <TableWrap>
          <Table>
            <THead>
              <tr>
                <TH>Order</TH>
                <TH>Pharmacy</TH>
                <TH className="text-right">Items</TH>
                <TH>Status</TH>
                <TH className="text-right">Total</TH>
                <TH>Placed</TH>
                <TH>
                  <span className="sr-only">Open</span>
                </TH>
              </tr>
            </THead>
            <tbody>
              {rows.map(({ order, merchant, itemCount }) => (
                <TR key={order.id}>
                  <TD className="font-mono text-[12px] text-ink-muted">{order.id}</TD>
                  <TD>
                    <div className="text-[13px] font-medium text-ink">{merchant?.name ?? "—"}</div>
                    <div className="text-[11.5px] text-ink-muted">{merchant?.area}</div>
                  </TD>
                  <TD className="text-right text-[13px] tabular-nums">{itemCount}</TD>
                  <TD>
                    <Badge tone={statusTone(order.status)} dot>
                      {orderStatusLabel(order.status)}
                    </Badge>
                  </TD>
                  <TD className="text-right text-[13px] font-medium tabular-nums">
                    {naira(order.totalNgn)}
                  </TD>
                  <TD className="text-[12px] whitespace-nowrap text-ink-muted">
                    {relativeTime(order.createdAt)}
                  </TD>
                  <TD className="text-right">
                    <Link
                      href={`/orders/${order.id}`}
                      className={buttonStyles({ variant: "secondary", size: "sm" })}
                    >
                      Open
                    </Link>
                  </TD>
                </TR>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </div>
  );
}
