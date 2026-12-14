import Link from "next/link";
import { getSession } from "@/lib/auth/session";
import { landingPath } from "@/lib/auth/guard";
import { Badge } from "@/components/ui/badge";
import {
  IconArrowRight,
  IconBike,
  IconCheck,
  IconClipboard,
  IconPill,
  IconSearch,
  IconShield,
  IconStore,
  IconUpload,
  IconWallet,
} from "@/components/ui/icons";

const STEPS = [
  {
    icon: IconUpload,
    title: "Upload",
    body: "Photograph the prescription in good light. There is nothing to type.",
  },
  {
    icon: IconSearch,
    title: "We read it",
    body: "Each drug, strength and quantity is extracted. Uncertain lines are flagged for you to confirm.",
  },
  {
    icon: IconStore,
    title: "We ask",
    body: "Pharmacies that are online near you get the list and the scan, and answer line by line with prices.",
  },
  {
    icon: IconWallet,
    title: "You choose",
    body: "Compare who can fill the most of your prescription, at what total, and pay once.",
  },
  {
    icon: IconBike,
    title: "We deliver",
    body: "A rider collects the package and you follow every step to your door.",
  },
] as const;

export default async function Home() {
  const actor = await getSession();

  return (
    <div className="flex flex-col gap-16 pb-8">
      <section className="grid items-center gap-10 pt-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:pt-12">
        <div>
          <Badge tone="brand" dot>
            Prescriptions, without the trek
          </Badge>
          <h1 className="mt-5 text-4xl font-semibold tracking-tight text-balance text-ink sm:text-5xl">
            One upload.
            <br />
            <span className="text-brand-700">Every medicine, sourced.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-muted">
            In Nigeria a prescription often means walking from one pharmacy to the next, hoping each
            one has what the doctor ordered. medDeliba reads the page, asks the pharmacies near you
            what is actually on the shelf right now, and gets the whole course to your door.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href={actor ? "/prescriptions/new" : "/sign-in?next=%2Fprescriptions%2Fnew"}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-brand-600 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-700"
            >
              Upload a prescription
              <IconArrowRight className="size-4" />
            </Link>
            <Link
              href={actor ? landingPath(actor) : "/sign-in"}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-line-strong bg-white px-5 text-sm font-semibold text-ink shadow-sm transition-colors hover:bg-surface-muted"
            >
              {actor ? "Open my workspace" : "Sign in to the demo"}
            </Link>
          </div>
          <dl className="mt-8 grid max-w-lg grid-cols-3 gap-4 border-t border-line pt-5">
            {[
              ["Private", "Scans shared per request"],
              ["Live", "Prices from the shelf"],
              ["Tracked", "Rider to your door"],
            ].map(([term, detail]) => (
              <div key={term}>
                <dt className="text-[11px] font-semibold tracking-[0.1em] text-ink-soft uppercase">
                  {term}
                </dt>
                <dd className="mt-1 text-[13px] leading-snug text-ink-muted">{detail}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="relative">
          <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-br from-brand-100/70 via-canvas to-info-50/60" />
          <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-pop">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-lg bg-brand-600 text-white">
                  <IconPill className="size-4" />
                </span>
                <p className="text-[13px] font-semibold text-ink">Sourcing request</p>
              </div>
              <Badge tone="info" dot>
                14:52 left
              </Badge>
            </div>

            <div className="space-y-3 px-5 py-4">
              {[
                ["Amoxicillin 500 mg", "21 capsules", true],
                ["Artemether/Lumefantrine", "1 pack", true],
                ["Ibuprofen 400 mg", "9 tablets", true],
                ["Salbutamol inhaler", "not confirmed", false],
              ].map(([name, detail, ready]) => (
                <div
                  key={name as string}
                  className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-muted px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-ink">{name}</p>
                    <p className="text-[11px] text-ink-muted">{detail}</p>
                  </div>
                  <span
                    className={`flex size-5 shrink-0 items-center justify-center rounded-full ${
                      ready ? "bg-brand-600 text-white" : "border border-line-strong text-ink-soft"
                    }`}
                  >
                    {ready ? (
                      <IconCheck className="size-3" />
                    ) : (
                      <span className="text-[10px]">?</span>
                    )}
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-line bg-surface-muted px-5 py-4">
              <div className="flex items-center justify-between text-[12px] text-ink-muted">
                <span>3 of 4 pharmacies replied</span>
                <span className="font-semibold text-brand-700">Best basket ₦76,000</span>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-sunken">
                <div className="h-full w-3/4 rounded-full bg-brand-500" />
              </div>
            </div>
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-ink-soft">
            <IconShield className="size-3.5" />
            Your scan is only visible to pharmacies you send it to.
          </p>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-brand-700 uppercase">
              How it works
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-ink">
              Five steps, one afternoon saved
            </h2>
          </div>
          <p className="max-w-md text-sm text-ink-muted">
            The patient does one thing. Everything else is coordination between the system, the
            pharmacy and the rider.
          </p>
        </div>

        <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              className="rounded-xl border border-line bg-surface p-4 shadow-card"
            >
              <div className="flex items-center justify-between">
                <span className="flex size-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                  <step.icon className="size-4" />
                </span>
                <span className="text-[11px] font-semibold text-ink-soft tabular-nums">
                  0{index + 1}
                </span>
              </div>
              <h3 className="mt-4 text-sm font-semibold text-ink">{step.title}</h3>
              <p className="mt-1 text-[12.5px] leading-relaxed text-ink-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="for-pharmacies" className="scroll-mt-24">
        <div className="grid gap-6 rounded-2xl border border-line bg-surface p-6 shadow-card lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] lg:p-8">
          <div>
            <Badge tone="neutral">For pharmacies</Badge>
            <h2 className="mt-4 text-2xl font-semibold tracking-tight text-ink">
              No stock catalogue. Ever.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-muted">
              Asking pharmacies to keep a stock list current always fails: walk-in customers drain
              shelves minute to minute, so any list is wrong by lunchtime, and no owner will
              maintain it. medDeliba never claims to know what is on a shelf. It asks the pharmacist
              standing in front of it, for this prescription, right now — so the price a patient
              sees is true at the moment they pay.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Badge tone="neutral">Answer in under a minute</Badge>
              <Badge tone="neutral">See the original scan</Badge>
              <Badge tone="neutral">Pack only paid orders</Badge>
            </div>
          </div>

          <div className="grid gap-3">
            {[
              {
                icon: IconClipboard,
                title: "Answer line by line",
                body: "Tick what is on the shelf, type the quantity and your unit price. Nothing to import.",
              },
              {
                icon: IconStore,
                title: "Go online when you are at the counter",
                body: "Requests only reach stores that are online, so a closed shop is never given a dead request.",
              },
              {
                icon: IconBike,
                title: "A rider is called for you",
                body: "Once an order is packed, nearby riders see the package and claim it.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="flex gap-3 rounded-xl border border-line bg-surface-muted p-4"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-700 shadow-sm">
                  <item.icon className="size-[18px]" />
                </span>
                <div>
                  <p className="text-[13px] font-semibold text-ink">{item.title}</p>
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-muted">{item.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="flex flex-col items-start justify-between gap-4 rounded-2xl bg-ink px-6 py-7 text-white sm:flex-row sm:items-center lg:px-8">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Try the whole flow</h2>
          <p className="mt-1 text-sm text-white/70">
            The demo includes one patient, six pharmacies, three riders and an operations view.
          </p>
        </div>
        <Link
          href={actor ? landingPath(actor) : "/sign-in"}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-ink transition-colors hover:bg-brand-50"
        >
          {actor ? "Open my workspace" : "Sign in with the demo code"}
          <IconArrowRight className="size-4" />
        </Link>
      </section>
    </div>
  );
}
