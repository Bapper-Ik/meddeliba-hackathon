import Link from "next/link";
import { uploadPrescriptionAction } from "@/lib/actions";
import { requirePatient } from "@/lib/auth/guard";
import { extractionMode } from "@/lib/extraction";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FlowSteps } from "@/components/ui/flow-steps";
import { PageHeader } from "@/components/ui/page-header";
import { IconClipboard, IconUpload, IconShield } from "@/components/ui/icons";

// Reads live demo state on every request; prerendering would freeze it.
export const dynamic = "force-dynamic";

export const metadata = { title: "Upload prescription" };

export default async function NewPrescriptionPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requirePatient("/prescriptions/new");
  const live = extractionMode() === "bedrock";
  const { error } = await searchParams;

  return (
    <div className="flex flex-col gap-6">
      <FlowSteps current={0} />

      <PageHeader
        eyebrow="Step 1 of 3"
        title="Upload your prescription"
        description="Photograph the whole page in good light. That is the only thing you have to do — medDeliba reads it and takes it from here."
      />

      {error && (
        <Alert tone="danger" title="That did not work">
          {error}
        </Alert>
      )}

      {!live && (
        <Alert tone="info" title="Sample mode">
          Bedrock model access is not enabled on this AWS project yet, so uploads are read from the
          bundled sample prescription. The rest of the flow — pharmacy notification, offers,
          checkout and delivery — is fully live.
        </Alert>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Take or choose a photo</CardTitle>
              <p className="mt-0.5 text-[12.5px] text-ink-muted">PNG, JPEG or WebP, up to 4 MB.</p>
            </div>
            <span className="flex size-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
              <IconUpload className="size-[18px]" />
            </span>
          </CardHeader>
          <CardBody>
            <form action={uploadPrescriptionAction} className="flex flex-col gap-4">
              <div>
                <label htmlFor="prescription" className="block text-[13px] font-medium text-ink">
                  Prescription image
                </label>
                <input
                  id="prescription"
                  name="prescription"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  capture="environment"
                  className="mt-1.5 block w-full cursor-pointer rounded-lg border border-dashed border-line-strong bg-surface-muted px-3 py-3 text-[13px] text-ink-muted file:mr-4 file:cursor-pointer file:rounded-md file:border-0 file:bg-white file:px-3 file:py-2 file:text-[12.5px] file:font-semibold file:text-brand-800 file:shadow-sm hover:file:bg-brand-50"
                />
              </div>

              <Button type="submit" size="lg">
                Read my prescription
              </Button>

              <p className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-ink-soft">
                <IconShield className="mt-0.5 size-3.5 shrink-0" />
                Your prescription is only shared with pharmacies you send it to, and only for this
                request.
              </p>
            </form>
          </CardBody>

          <CardFooter className="items-start">
            <div className="flex gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-sunken text-ink-muted">
                <IconClipboard className="size-[18px]" />
              </span>
              <div>
                <h3 className="text-[13px] font-semibold text-ink">No photo handy?</h3>
                <p className="mt-0.5 max-w-md text-[12px] leading-relaxed text-ink-muted">
                  Load the sample prescription used in the demo — four medicines, one line written
                  in shorthand, one that cannot be read.
                </p>
                <form action={uploadPrescriptionAction} className="mt-3">
                  <input type="hidden" name="sample" value="1" />
                  <Button type="submit" variant="secondary" size="sm">
                    Use the sample prescription
                  </Button>
                </form>
              </div>
            </div>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>What happens next</CardTitle>
          </CardHeader>
          <CardBody>
            <ol className="space-y-3">
              {[
                "We read each medicine, strength and quantity off the page.",
                "You check anything we were unsure about.",
                "Nearby pharmacies that are online are asked what they have today.",
                "You compare prices and choose the store, then check out.",
                "A rider collects the package and you follow it to your door.",
              ].map((line, index) => (
                <li key={line} className="flex gap-3">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-surface-sunken text-[10px] font-semibold text-ink-muted">
                    {index + 1}
                  </span>
                  <span className="text-[12.5px] leading-relaxed text-ink-muted">{line}</span>
                </li>
              ))}
            </ol>
          </CardBody>
          <CardFooter>
            <Link
              href="/orders"
              className="text-[12.5px] font-medium text-ink-muted transition-colors hover:text-ink"
            >
              ← My orders
            </Link>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
