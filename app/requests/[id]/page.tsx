import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { chooseOfferAction } from "@/lib/actions";
import { requireActor } from "@/lib/auth/guard";
import { naira, timeLeft } from "@/lib/format";
import { rankOffers } from "@/lib/offers";
import {
  getPrescription,
  getRequest,
  listOfferSummaries,
  listPrescriptionItems,
  listRecipients,
  merchantById,
} from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, CardBody, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FlowSteps } from "@/components/ui/flow-steps";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TD, TH, THead, TR, TableWrap } from "@/components/ui/table";
import { IconClock, IconStore } from "@/components/ui/icons";

export const metadata = { title: "Pharmacy offers" };

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requireActor(["patient", "admin"], `/requests/${id}`);

  const request = await getRequest(id);
  if (!request) notFound();
  if (actor.role !== "admin" && request.patientId !== actor.sub) notFound();

  const prescription = await getPrescription(request.prescriptionId);
  if (!prescription) notFound();

  const items = await listPrescriptionItems(prescription.id);
  const recipients = await listRecipients(request.id);
  const offers = rankOffers(await listOfferSummaries(request.id));
  const topId = offers[0]?.offer.id;
  const responded = recipients.filter((r) => r.state === "responded").length;

  const recipientBadges = (
    await Promise.all(
      recipients.map(async (recipient) => {
        const merchant = await merchantById(recipient.merchantId);
        return merchant
          ? { id: recipient.id, name: merchant.name, area: merchant.area, state: recipient.state }
          : null;
      }),
    )
  ).filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const allLines = offers.every((summary) => summary.coverage === 1);

  return (
    <div className="flex flex-col gap-6">
      <AutoRefresh seconds={8} />
      <FlowSteps current={2} />

      <PageHeader
        eyebrow="Step 3 of 3"
        title="Who has your medicines"
        description={
          offers.length === 0
            ? "We are asking the pharmacies that are online right now."
            : "Compare what each store can fill and what it costs, then choose one."
        }
        actions={
          <>
            <Badge tone={request.status === "collecting" ? "info" : "warning"} dot>
              <IconClock className="size-3" />
              {request.status === "collecting" ? timeLeft(request.expiresAt) : request.status}
            </Badge>
            <Badge tone="neutral">
              {responded}/{recipients.length} replied
            </Badge>
          </>
        }
      />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Your prescription</CardTitle>
            <p className="mt-0.5 text-[12px] text-ink-muted">
              {items.length} medicines · sent to {recipients.length} pharmacies within{" "}
              {request.radiusKm} km
            </p>
          </div>
          <Link
            href={`/prescriptions/${prescription.id}`}
            className={buttonStyles({ variant: "secondary", size: "sm" })}
          >
            View scan
          </Link>
        </CardHeader>
        <CardBody>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((item) => (
              <li
                key={item.id}
                className="rounded-lg border border-line bg-surface-muted px-3 py-2.5"
              >
                <p className="text-[10.5px] font-medium tracking-wide text-ink-soft uppercase">
                  Line {item.lineNo}
                </p>
                <p className="mt-0.5 text-[12.5px] font-medium text-ink">
                  {item.name}
                  {item.strength ? ` ${item.strength}` : ""}
                </p>
                <p className="text-[11.5px] text-ink-muted">
                  {item.quantity ?? "?"} {item.quantity === 1 ? "unit" : "units"}
                </p>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      {offers.length === 0 ? (
        <Card>
          <CardBody className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-info-50 text-info-700">
                <IconStore className="size-[18px]" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-ink">Waiting for the first answer</h2>
                <p className="mt-1 text-[12.5px] leading-relaxed text-ink-muted">
                  These pharmacies were notified and can see your scan. Open the pharmacy side in
                  another tab to answer as one of them.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {recipientBadges.map((entry) => (
                <Badge
                  key={entry.id}
                  tone={entry.state === "responded" ? "success" : "neutral"}
                  dot
                >
                  {entry.name} · {entry.area}
                </Badge>
              ))}
            </div>
            {recipientBadges.length === 0 && (
              <EmptyState
                title="No pharmacy was online"
                description="Go back to your prescription and try again when a nearby store is online."
                action={
                  <Link
                    href={`/prescriptions/${prescription.id}`}
                    className={buttonStyles({ variant: "secondary", size: "sm" })}
                  >
                    Back to the prescription
                  </Link>
                }
              />
            )}
          </CardBody>
          <CardFooter>
            <Link
              href="/pharmacy"
              className="text-[12.5px] font-medium text-brand-700 hover:underline"
            >
              Open the pharmacy side →
            </Link>
          </CardFooter>
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">Offers</h2>
              <p className="text-[11.5px] text-ink-muted">
                Ranked by coverage first, then basket price.
              </p>
            </div>

            <TableWrap>
              <Table>
                <THead>
                  <tr>
                    <TH>Pharmacy</TH>
                    <TH>Area</TH>
                    <TH>Covers</TH>
                    <TH className="text-right">Basket</TH>
                    <TH className="text-right">Delivery</TH>
                    <TH className="text-right">Total</TH>
                    <TH>
                      <span className="sr-only">Choose</span>
                    </TH>
                  </tr>
                </THead>
                <tbody>
                  {offers.map((summary) => {
                    const isTop = summary.offer.id === topId;
                    return (
                      <TR key={summary.offer.id} className={isTop ? "bg-brand-50/60" : undefined}>
                        <TD>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[13px] font-semibold text-ink">
                              {summary.merchant.name}
                            </span>
                            {isTop && <Badge tone="brand">Top pick</Badge>}
                          </div>
                          {summary.offer.note && (
                            <div className="mt-0.5 text-[11.5px] text-ink-muted">
                              {summary.offer.note}
                            </div>
                          )}
                        </TD>
                        <TD className="text-[12.5px] text-ink-muted">{summary.merchant.area}</TD>
                        <TD>
                          <Badge
                            tone={
                              summary.coverage === 1
                                ? "success"
                                : summary.coverage >= 0.5
                                  ? "warning"
                                  : "danger"
                            }
                          >
                            {summary.coveredLines}/{summary.totalLines} lines
                          </Badge>
                        </TD>
                        <TD className="text-right text-[13px] tabular-nums">
                          {naira(summary.itemsTotalNgn)}
                        </TD>
                        <TD className="text-right text-[13px] text-ink-muted tabular-nums">
                          {naira(800)}
                        </TD>
                        <TD className="text-right text-[13px] font-semibold tabular-nums">
                          {naira(summary.itemsTotalNgn + 800)}
                        </TD>
                        <TD className="text-right">
                          <form action={chooseOfferAction}>
                            <input type="hidden" name="offerId" value={summary.offer.id} />
                            <Button type="submit" size="sm">
                              Choose
                            </Button>
                          </form>
                        </TD>
                      </TR>
                    );
                  })}
                </tbody>
              </Table>
            </TableWrap>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">Price per medicine</h2>
              <p className="text-[11.5px] text-ink-muted">Unit price quoted by each store.</p>
            </div>

            <TableWrap>
              <Table>
                <THead>
                  <tr>
                    <TH>Medicine</TH>
                    <TH className="text-right">Qty</TH>
                    {offers.map((summary) => (
                      <TH key={summary.offer.id} className="text-right">
                        {summary.merchant.name}
                      </TH>
                    ))}
                  </tr>
                </THead>
                <tbody>
                  {items.map((item) => (
                    <TR key={item.id}>
                      <TD>
                        <span className="text-[12.5px] font-medium text-ink">
                          {item.name}
                          {item.strength ? ` ${item.strength}` : ""}
                        </span>
                      </TD>
                      <TD className="text-right text-[12.5px] tabular-nums">
                        {item.quantity ?? "?"}
                      </TD>
                      {offers.map((summary) => {
                        const line = summary.offer.lines.find(
                          (entry) => entry.prescriptionItemId === item.id,
                        );
                        const available = line?.available && line.unitPriceNgn != null;
                        return (
                          <TD
                            key={`${summary.offer.id}-${item.id}`}
                            className={`text-right text-[12.5px] tabular-nums ${
                              available ? "text-ink" : "text-ink-soft"
                            }`}
                          >
                            {available ? naira(line.unitPriceNgn ?? 0) : "—"}
                          </TD>
                        );
                      })}
                    </TR>
                  ))}
                </tbody>
              </Table>
            </TableWrap>

            <p className="text-[11.5px] leading-relaxed text-ink-soft">
              Baskets show only the medicines each store confirmed. Prices are what the pharmacy
              quoted moments ago, in naira.
              {!allLines &&
                " No single store covers the whole prescription; the top pick covers the most lines at the lowest basket price."}
            </p>
          </div>
        </>
      )}
    </div>
  );
}
