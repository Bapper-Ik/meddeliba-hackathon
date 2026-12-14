# medDeliba — architecture and MVP scope

## The problem

A patient in Nigeria leaves a consultation with a paper prescription and no way to know which
pharmacy has what. Stock is fragmented across small, independent medicine stores, so a
four-drug prescription can mean four stops, a wasted day, and a course started late. Late or
partial treatment has real clinical consequences.

## The core insight

Pharmacy stock is _unreliable to record and reliable to ask about_. Walk-in customers drain
shelves minute to minute, so any catalogue the merchant has to keep updated is wrong within a
day — and merchants will not maintain it. medDeliba therefore does not read inventory. It
fan-outs the prescription as a live request and each store answers from the shelf in front of
them, for this patient, right now.

## Product model

**Store side (self-serve onboarding, like an e-commerce merchant)**

1. Merchant registers the store: name, area, address, phone, opening hours, online/offline.
2. Merchant goes online when they are behind the counter.
3. On an incoming request, the store sees **the prescription image itself** (so AI extraction
   errors can be caught by a human) plus the extracted drug lines.
4. The store answers per line: available (with price and quantity) or not available.
5. Later it receives paid orders to pack and hand to a courier.

**Patient side**

1. Upload a photo of the prescription — the only thing the patient does at the start.
2. AI extracts drugs, strength and quantity; low-confidence lines are flagged for confirmation.
3. The request is broadcast to nearby online stores.
4. As stores respond, the patient sees an offers table: which store has which drugs, at what
   price, and what share of the prescription is covered.
5. The patient picks the store, reviews the basket, pays.
6. The store packs; a delivery agent claims the package; the order is tracked in real time.

## Order shape

One order belongs to one store — the patient chooses that store on price and coverage. The
offers view answers "who can fulfil the most of this, cheapest"; checkout is a single-store
basket. If a prescription cannot be covered by one store, the patient may place a second order
with another store from the same offers screen.

## Architecture

```
Next.js 16 App Router on AWS Amplify Hosting (SSR)
│
├── /prescriptions/new        upload → extraction review → broadcast
├── /requests/[id]            live offers: stores × drugs × prices → choose → checkout
├── /orders/[id]              order status + real-time timeline
├── /pharmacy                 online toggle, request inbox, pack queue
└── /courier                  available packages, claim, delivery status updates
│
├── Amazon S3 — private prescription scans, streamed through /api/scans
├── Amazon DynamoDB — prescriptions, items, requests, offers, orders, events
├── Amazon Bedrock (Claude, eu-north-1) — vision extraction, server-side only
└── Hand-written SigV4 (lib/aws/sigv4.ts) — no SDK in the bundle
```

| Decision                                            | Reason                                                          |
| --------------------------------------------------- | --------------------------------------------------------------- |
| Request/response sourcing, no inventory catalogue   | Matches how small pharmacies actually operate                   |
| Amplify Hosting + Next.js SSR                       | Hackathon requires Amplify; Next.js 16 SSR is supported         |
| DynamoDB instead of Amplify Gen 3 Postgres          | `amplifygen3` allows zero apps on this project                  |
| Bedrock `claude-haiku-4-5` via EU inference profile | Vision-capable in `eu-north-1`, cheap per page                  |
| No Textract                                         | Not in `eu-north-1`, paid-plan only                             |
| Prescription image shown to merchant                | Human check on AI extraction; builds trust                      |
| Simulated payment behind a provider seam            | Gateway integration is not the risk worth taking in a live demo |

### Hosting constraint discovered

`aws amplifygen3 create` fails with `You've reached the maximum number of apps for your
account`: the applied value of quota `L-437F4782` is `0.0` while the service default is `25`,
so a Service Quotas increase is rejected (`must provide a quota value greater than the default`).
It needs a plan upgrade in AWS Settings or a Support case. Classic Amplify Hosting
(`aws amplify`) does work, and the app targets it.

### DynamoDB persistence

Amplify SSR runs on compute that may serve two requests from different instances, so no state
is kept in process memory. `lib/dynamo.ts` is a small dependency-free DynamoDB client (reusing
`lib/aws/sigv4.ts`), and `lib/store.ts` stores every entity as one item in a single table:
generic `pk`/`sk` keys, an entity type tag, and the record serialised as JSON. That avoids an
attribute marshaller and keeps the data shape identical to `lib/types.ts`.

Index rows (`item_index`, `offer_index`, `merchant_inbox`, `merchant_order`, `patient_order`,
`courier_order`) turn each screen's lookup into a single query. Fan-out writes run in parallel
so a request reaching six stores costs about two round trips, not twelve.

## Data model (draft)

- `merchants` — owner account, store name, area, address, phone, hours, online, verified
- `prescriptions` — patient, image reference, extraction JSON, status
- `prescription_items` — raw text, resolved drug, strength, quantity, confidence
- `requests` — prescription, status, radius, expires_at
- `request_recipients` — request, merchant, notified_at, state (notified/viewed/responded)
- `offers` — request, merchant, prescription item, available qty, unit price
- `orders` — patient, merchant, total, status, paid_at
- `order_items` — order, prescription item, qty, unit price
- `couriers` — profile, online, vehicle
- `deliveries` — order, courier, status, timestamps
- `order_events` — order, actor, state, created_at (the timeline)

### DynamoDB shape

A single table with a generic key, and one access pattern per screen:

| Entity               | PK              | SK                   |
| -------------------- | --------------- | -------------------- |
| merchant             | `MERCHANT#<id>` | `PROFILE`            |
| prescription         | `RX#<id>`       | `META`               |
| prescription item    | `RX#<id>`       | `ITEM#<lineNo>`      |
| request              | `REQ#<id>`      | `META`               |
| recipient            | `REQ#<id>`      | `RCPT#<merchantId>`  |
| offer                | `REQ#<id>`      | `OFFER#<merchantId>` |
| order                | `ORDER#<id>`    | `META`               |
| order item           | `ORDER#<id>`    | `ITEM#<n>`           |
| order event          | `ORDER#<id>`    | `EVENT#<timestamp>`  |
| merchant inbox       | `MERCHANT#<id>` | `REQ#<requestId>`    |
| courier queue        | `COURIER#<id>`  | `ORDER#<orderId>`    |
| scan lookup          | `SCAN#<key>`    | `META`               |
| prescription→request | `RX#<id>`       | `REQUEST`            |
| payment marker       | `ORDER#<id>`    | `PAYMENT`            |
| rider claim marker   | `ORDER#<id>`    | `CLAIM`              |

Every write that moves an order also writes its `EVENT` item, which is what makes the patient's
timeline exact rather than reconstructed. Conditional writes on the `PAYMENT` and `CLAIM`
markers make payment and rider claims idempotent under concurrency.

Access control: a signed, HttpOnly session cookie carries the actor's role and store/rider id.
Every protected page and server action calls the guards in `lib/auth/guard.ts`; cross-tenant
reads return 404 so resource ids cannot be probed. The demo identity directory stands in for
Cognito federation — replacing it means changing the sign-in action only. Prescription scans are
private in S3 and streamed through `/api/scans` after checking the stored patient/recipient
relationship.

## Order lifecycle

`awaiting_payment → paid → packing → ready_for_pickup → assigned → picked_up → delivering →
delivered`, with a `cancelled` branch before packing starts. The allowed next state, the role
that may cause it and the ownership rule live in one table (`lib/domain/orders.ts`); the client
never supplies an actor. Every transition writes an `order_event`, which is what the patient
timeline renders.

## Interface

The UI is a small design system rather than page-by-page styling: Tailwind v4 tokens in
`app/globals.css`, primitives in `components/ui/` (button, card, table, badge, alert, field,
stat, empty state, stepper) and a role-aware shell in `app/layout.tsx`. Pharmacy, rider and
operations screens share the same density and status vocabulary as the patient flow, because
the handoff between them is the product.

## MVP in scope

- Merchant signup, online/offline toggle, request inbox with prescription preview
- Upload (camera or file) → AI extraction with per-line confidence → manual correction
- Broadcast to nearby online merchants → per-line offers with prices
- Offers comparison, store choice, checkout with simulated payment
- Pack → courier claim → status updates → patient timeline
- Seeded demo network: 6 stores, 40 drugs, so the flow always completes on stage

## Out of scope for v1

Real payment gateway, live rider GPS, prescription verification by a licensed pharmacist,
push notifications, multi-city logistics, in-app chat with the store.

## Hackathon deliverables checklist

- [x] Agent Toolkit installed with the Amplify skill, and the skill was loaded and used
- [x] Whole flow verified end to end in a browser (upload → delivered)
- [x] GitHub-ready repo with README
- [x] Amplify Hosting deployment (Gen 3 blocked by app quota; classic WEB_COMPUTE used)
- [x] Public live URL
- [x] DynamoDB persistence verified end to end against the live table
- [x] Whole flow re-verified on the live URL, then demo rows cleaned
- [x] Role-based access control, private scans, idempotent payment and claims
- [x] Unit tests and CI (typecheck, lint, test, build)
- [ ] Bedrock model access form submitted (sample mode until then)
- [ ] Demo video, under 3 minutes
- [ ] Article, 500+ words
- [ ] Category tag
- [x] Original, previously unpublished work

## Demo metrics worth instrumenting

- Stores contacted before the prescription is covered
- Share of prescriptions fully covered by the chosen store
- Time from upload to a confirmed basket
- Extraction accuracy on the sample prescriptions used in the demo
