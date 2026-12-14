import Link from "next/link";
import { requireActor } from "@/lib/auth/guard";
import { listCouriers, listMerchants, merchantStats } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Stat } from "@/components/ui/stat";
import { Table, TD, TH, THead, TR, TableWrap } from "@/components/ui/table";
import { IconBike, IconStore, IconUsers } from "@/components/ui/icons";

export const dynamic = "force-dynamic";

export const metadata = { title: "Operations" };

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
  const ridersOnline = couriers.filter((courier) => courier.online).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Operations"
        title="Network overview"
        description="A read-only view of the supply side. Store staff see only their own dashboard; this page exists so an operator can spot a store that has gone dark or is sitting on paid orders."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Pharmacies" value={merchants.length} icon={<IconStore className="size-4" />} />
        <Stat
          label="Online now"
          value={online}
          tone="brand"
          icon={<IconUsers className="size-4" />}
        />
        <Stat
          label="Riders"
          value={`${ridersOnline}/${couriers.length}`}
          icon={<IconBike className="size-4" />}
          hint="online right now"
        />
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-base font-semibold text-ink">Pharmacies</h2>
        <TableWrap>
          <Table>
            <THead>
              <tr>
                <TH>Pharmacy</TH>
                <TH>Status</TH>
                <TH className="text-right">To answer</TH>
                <TH className="text-right">To pack</TH>
                <TH className="text-right">Delivered</TH>
                <TH>
                  <span className="sr-only">Open</span>
                </TH>
              </tr>
            </THead>
            <tbody>
              {rows.map(({ merchant, stats }) => (
                <TR key={merchant.id}>
                  <TD>
                    <div className="text-[13px] font-semibold text-ink">{merchant.name}</div>
                    <div className="text-[11.5px] text-ink-muted">{merchant.area}</div>
                  </TD>
                  <TD>
                    <Badge tone={merchant.online ? "success" : "neutral"} dot>
                      {merchant.online ? "Online" : "Offline"}
                    </Badge>
                  </TD>
                  <TD className="text-right text-[13px] tabular-nums">{stats.incoming}</TD>
                  <TD className="text-right text-[13px] tabular-nums">{stats.toPack}</TD>
                  <TD className="text-right text-[13px] tabular-nums">{stats.delivered}</TD>
                  <TD className="text-right">
                    <Link
                      href={`/pharmacy/${merchant.slug}`}
                      className={buttonStyles({ variant: "ghost", size: "sm" })}
                    >
                      Open
                    </Link>
                  </TD>
                </TR>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Riders</CardTitle>
          <Badge tone="neutral">{couriers.length}</Badge>
        </CardHeader>
        <CardBody>
          <ul className="grid gap-2 sm:grid-cols-3">
            {couriers.map((courier) => (
              <li
                key={courier.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-muted px-3 py-2.5"
              >
                <div>
                  <p className="text-[13px] font-medium text-ink">{courier.name}</p>
                  <p className="text-[11.5px] text-ink-muted capitalize">{courier.vehicle}</p>
                </div>
                <Badge tone={courier.online ? "success" : "neutral"} dot>
                  {courier.online ? "Online" : "Offline"}
                </Badge>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  );
}
