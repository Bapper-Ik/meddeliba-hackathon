import Link from "next/link";
import { notFound } from "next/navigation";
import { broadcastAction, confirmLineAction } from "@/lib/actions";
import { requirePatient } from "@/lib/auth/guard";
import { drugById } from "@/lib/catalogue";
import { getPrescription, listPrescriptionItems, pendingItemCount } from "@/lib/store";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, CardBody, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Label } from "@/components/ui/field";
import { FlowSteps } from "@/components/ui/flow-steps";
import { PageHeader } from "@/components/ui/page-header";
import { IconAlert, IconCheck, IconStore } from "@/components/ui/icons";

export const metadata = { title: "Check prescription" };

export default async function ReviewPrescriptionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requirePatient(`/prescriptions/${id}`);

  const prescription = await getPrescription(id);
  if (!prescription) notFound();
  // A patient must not learn that another patient's prescription id exists.
  if (actor.role !== "admin" && prescription.patientId !== actor.sub) notFound();

  const items = await listPrescriptionItems(prescription.id);
  const pending = await pendingItemCount(prescription.id);

  return (
    <div className="flex flex-col gap-6">
      <FlowSteps current={1} />

      <PageHeader
        eyebrow="Step 2 of 3"
        title="Check what we read"
        description="Every line below was taken from your prescription. Lines we were not sure about are flagged — please correct them, because pharmacies will dispense against this list."
      />

      {prescription.extractionMode === "fixture" && (
        <Alert tone="info" title="Sample mode">
          These lines come from the demo prescription, not from a model reading your image.
        </Alert>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <div className="lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Your prescription</CardTitle>
                <p className="mt-0.5 text-[12px] text-ink-muted">
                  {prescription.prescriberName ?? "Prescriber not detected"}
                  {prescription.prescriberClinic ? ` · ${prescription.prescriberClinic}` : ""}
                </p>
              </div>
              <Badge tone="neutral">{items.length} lines</Badge>
            </CardHeader>
            <CardBody className="bg-surface-muted p-3">
              <img
                src={prescription.imageUrl}
                alt="Uploaded prescription"
                className="mx-auto max-h-[420px] w-full rounded-lg border border-line bg-white object-contain"
              />
            </CardBody>
            {prescription.unreadable.length > 0 && (
              <CardFooter className="block">
                <p className="text-[12px] font-semibold text-ink">Could not be read</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[12px] leading-relaxed text-ink-muted">
                  {prescription.unreadable.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </CardFooter>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          {prescription.notes && (
            <Alert tone="warning" title="Check with your pharmacist">
              {prescription.notes}
            </Alert>
          )}

          {items.map((item) => {
            const drug = drugById(item.drugId);
            const needsAttention = !item.confirmed || item.confidence < 0.6;
            return (
              <article
                key={item.id}
                className="rounded-xl border border-line bg-surface p-4 shadow-card"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium tracking-wide text-ink-soft uppercase">
                      Line {item.lineNo}
                    </p>
                    <h2 className="mt-0.5 text-[15px] font-semibold text-ink">
                      {item.name}
                      {item.strength ? ` ${item.strength}` : ""}
                    </h2>
                    <p className="mt-0.5 text-[12.5px] text-ink-muted">
                      {item.dosage ?? "Dosage not stated"}
                      {item.quantity
                        ? ` · ${item.quantity} ${item.quantity === 1 ? "unit" : "units"}`
                        : ""}
                    </p>
                  </div>
                  <Badge
                    tone={needsAttention ? "warning" : "success"}
                    title={`Extraction confidence ${(item.confidence * 100).toFixed(0)}%`}
                  >
                    {item.confirmed ? (
                      <>
                        <IconCheck className="size-3" />
                        Confirmed
                      </>
                    ) : (
                      <>
                        <IconAlert className="size-3" />
                        Needs a check
                      </>
                    )}
                  </Badge>
                </div>

                <p className="mt-2.5 text-[11.5px] text-ink-soft">
                  Written as: <span className="font-mono text-ink-muted">{item.rawText}</span>
                  {drug ? ` · matched to ${drug.name} ${drug.strength}` : " · no catalogue match"}
                </p>

                {!item.confirmed && (
                  <form
                    action={confirmLineAction}
                    className="mt-3 rounded-lg border border-line bg-surface-muted p-3"
                  >
                    <input type="hidden" name="itemId" value={item.id} />
                    <input type="hidden" name="prescriptionId" value={prescription.id} />
                    <div className="flex flex-wrap items-end gap-2.5">
                      <Field className="min-w-36 flex-1">
                        <Label htmlFor={`name-${item.id}`}>Medicine</Label>
                        <Input
                          id={`name-${item.id}`}
                          name="name"
                          defaultValue={item.name}
                          required
                        />
                      </Field>
                      <Field className="w-28 flex-none">
                        <Label htmlFor={`strength-${item.id}`}>Strength</Label>
                        <Input
                          id={`strength-${item.id}`}
                          name="strength"
                          defaultValue={item.strength ?? ""}
                          placeholder="500 mg"
                        />
                      </Field>
                      <Button type="submit" size="md" className="shrink-0">
                        Confirm
                      </Button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}

          <Card>
            <CardBody className="flex flex-col gap-3">
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                  <IconStore className="size-[18px]" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-ink">
                    {pending === 0
                      ? "Everything checks out"
                      : `${pending} line${pending === 1 ? "" : "s"} to confirm`}
                  </h2>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-ink-muted">
                    When you send this, every pharmacy that is online right now gets the list and
                    your scan. They answer with what they have and at what price.
                  </p>
                </div>
              </div>

              <form action={broadcastAction}>
                <input type="hidden" name="prescriptionId" value={prescription.id} />
                <Button type="submit" size="lg" className="w-full" disabled={pending > 0}>
                  {pending > 0 ? "Confirm the flagged lines first" : "Ask nearby pharmacies"}
                </Button>
              </form>

              <div className="flex items-center justify-between text-[11.5px] text-ink-soft">
                <span>Step 3 of 3</span>
                <Link
                  href="/prescriptions/new"
                  className="font-medium text-ink-muted hover:text-ink"
                >
                  Start over
                </Link>
              </div>
            </CardBody>
          </Card>

          <div>
            <Link
              href="/orders"
              className={buttonStyles({ variant: "link", size: "sm", className: "px-0" })}
            >
              ← Back to my orders
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
