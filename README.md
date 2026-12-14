# medDeliba

**Upload a prescription. Get every medicine on it, from pharmacies that actually have it — without walking between stores.**

Built for the [Amplify Your Ideas](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas)
hackathon — category `#social-good`.

**Live:** https://main.d1brr9zhnpxhv7.amplifyapp.com

**Reviewer access code:** `meddeliba-2027` — sign in at
https://main.d1brr9zhnpxhv7.amplifyapp.com/sign-in and pick an identity. There is one patient,
six pharmacy staff accounts and three riders, because every screen is scoped to a role.

---

## The problem

In Nigeria, a prescription is often the start of a hunt rather than the end of a consultation.

A patient leaves the clinic holding paper and no idea which pharmacy stocks what. Stock is
fragmented across thousands of small, independent medicine stores, so the odds of one store
having every item on a four-drug prescription are low. The patient walks from store to store,
spending a day and transport money on drugs that should have been started yesterday. Some give
up and start a partial course — which is how resistance and relapse begin.

## The insight the product is built on

Every pharmacy marketplace asks merchants to keep a stock list current. It fails: walk-in
customers drain shelves minute to minute, the list is wrong by lunchtime, and no owner will
maintain a dashboard for a platform that has not yet brought them a single customer.

**medDeliba never claims to know what is on a shelf.** It asks the pharmacist standing in front
of it, for this prescription, right now. That single decision removes the largest reason
pharmacy platforms die, and it is why the prices a patient compares are true at the moment they
pay.

## How it works

1. **Patient uploads a photo of the prescription.** That is their only input at the start.
2. **AI reads it.** A vision model extracts each drug, strength, form and quantity. Lines it is
   unsure about are flagged for the patient to correct before anything is sent.
3. **Nearby online pharmacies are asked.** Each store receives the extracted list _and the
   original scan_, so the pharmacist dispenses against the prescription rather than the model.
   Stores answer line by line: have it, quantity, price — or not.
4. **The patient compares.** One table shows store × coverage × basket total. Nobody has to
   guess who is cheapest or who can actually fill the whole course.
5. **Checkout, packing, delivery.** The patient pays, the pharmacy packs, a rider claims the
   package, and the order status updates on the patient's timeline in real time.

## Architecture

```
Patient / Pharmacy / Rider
        │
        ▼
Next.js 16 (App Router)  ──►  AWS Amplify Hosting, SSR
        │
        ├── Amazon Bedrock (Claude, eu-north-1) — prescription extraction, server-side only
        ├── Amazon S3 — the uploaded prescription scan (private; streamed via /api/scans)
        └── Amazon DynamoDB — prescriptions, requests, offers, orders, order events
```

| Layer      | Choice                                              | Why                                                                              |
| ---------- | --------------------------------------------------- | -------------------------------------------------------------------------------- |
| Hosting    | AWS Amplify Hosting, Next.js SSR                    | The hackathon requires Amplify; Next.js 16 SSR is supported                      |
| Data       | DynamoDB                                            | Amplify Gen 3's managed Postgres is not available on this project (see Status)   |
| Scans      | S3, private bucket                                  | Photos are megabytes; a DynamoDB item is capped at 400 KB                        |
| AI         | Bedrock `claude-haiku-4-5` via EU inference profile | Vision input, available in `eu-north-1`, cheapest per page                       |
| AWS access | Hand-written SigV4 in `lib/aws/sigv4.ts`            | No SDK in the bundle; same credential path locally and in Lambda                 |
| Identity   | Signed session cookie, role-scoped                  | Cognito federation replaces the directory; guards and audit events stay the same |
| Payments   | Simulated, behind a seam                            | A real gateway in a 3-minute demo is a reliability risk; Paystack drops in later |

### Why there is no inventory catalogue

Covered above — it is the whole thesis. The schema mirrors it: `requests` are broadcast,
`request_recipients` track who was asked, and `offers` are per-request answers. There is no
stock table to go stale.

### Extraction contract

`docs/extraction.md` fixes the JSON the model must return, the confidence rules, and what
happens when a line cannot be matched to the drug catalogue. Extraction is a convenience, never
an authority: the pharmacist always sees the scan.

## Access control and operational practices

These are the parts that make it a system rather than a demo script:

- **Every page and server action is authorized on the server.** A patient can only read their
  own prescriptions and orders; pharmacy staff can only open their own store, answer requests
  addressed to it, and pack its own orders; a rider can only advance a delivery they claimed.
  Cross-tenant reads return 404, not 403, so resource ids cannot be probed.
- **Prescription scans are private.** S3 blocks public access, and `/api/scans` checks the
  stored patient/recipient relationship before streaming a byte. An unguessable key is not the
  control.
- **The order lifecycle is a table, not an `if` ladder** (`lib/domain/orders.ts`). The next
  state, the role allowed to cause it, and the ownership rule live together, and the UI cannot
  submit an actor of its own choosing.
- **Expected failures are typed** (`lib/errors.ts`) and logged; unexpected ones are logged with
  an event name and returned as a generic message. Pages show the actionable ones inline.
- **Payment and rider claims are idempotent.** A conditional DynamoDB write makes a double
  payment submit or two riders tapping Claim at once resolve to one event and one readable
  refusal.
- **Uploads are validated by signature**, not by the browser's MIME claim, and capped at 4 MB
  for the Amplify invocation path.
- **Sessions are HMAC-signed, HttpOnly, SameSite=Lax, Secure in production**, with an 8-hour
  lifetime and a signing key that the app refuses to start without. Sign-in is rate limited.
- **Security headers** are set in `next.config.ts`: HSTS, `nosniff`, frame denial, referrer
  policy and a restrictive permissions policy.
- **Structured JSON logs** carry event names and actor/order ids for CloudWatch Logs Insights.
- **CI gates every push**: typecheck, lint, 35 unit tests, and a production build
  (`.github/workflows/ci.yml`).

The tests cover the order state machine, offer pricing/ranking, naira validation, session
tokens and rate limiting. They run with `npm test`.

### Roles in the demo

| Identity                  | Lands on           | Can do                                              |
| ------------------------- | ------------------ | --------------------------------------------------- |
| Ada Obi (patient)         | `/orders`          | Upload, confirm lines, compare offers, pay, track   |
| Pharmacy staff (6 stores) | `/pharmacy/[slug]` | Answer requests for that store, pack paid orders    |
| Rider (3)                 | `/courier`         | Claim a packed package, advance the delivery        |
| Operations                | `/ops`             | Read-only network overview; unblock a stalled order |

The identity directory stands in for Cognito federation. Replacing it means changing
`lib/auth/actions.ts` to consume an OIDC callback; the signed session, guards and audit events
do not change.

## Status

The full flow runs end to end, verified in a browser:

- [x] Upload → AI extraction → per-line confidence → patient correction
- [x] Fan-out to online pharmacies only (offline stores are correctly skipped)
- [x] Merchant inbox with the prescription scan beside the extracted lines
- [x] Per-line offers with prices; offers table ranks by coverage then basket total
- [x] Checkout, simulated payment, pharmacy packing queue
- [x] Rider package claim and status updates
- [x] Patient timeline: 8 events from order created to delivered
- [x] DynamoDB persistence (`lib/dynamo.ts` + `lib/store.ts`), verified end to end against a real table
- [x] Deployed to AWS Amplify Hosting
- [x] Role-based access control, private scan streaming, idempotent payment and claims
- [x] Unit tests and CI (typecheck, lint, test, build)
- [ ] Bedrock model access (see below)

### Two limits worth knowing

**1. Bedrock model access is not enabled on this project.** Invoking any model returns
`ValidationException: Operation not allowed`, and the account reports
`You have not filled out the request form`. The fix is to submit the Anthropic use-case form in
the Bedrock console (Model access → Manage model access). Until then the app runs in **sample
mode**: the review screen says so plainly, and everything after extraction is fully live. The
extraction code path is real and will use Bedrock the moment access is granted.

**2. Amplify Gen 3 provisions zero apps on this project.** `aws amplifygen3 create` fails with
`You've reached the maximum number of apps for your account`; the applied quota is `0.0` while
the service default is `25`, so a Service Quotas increase is rejected — this needs a plan
upgrade in AWS Settings or an AWS Support case. **Amplify Hosting (classic) works**, which is
what the deployment targets.

## Running locally

Requires Node.js 22+, AWS credentials for the `meddeliba` profile (or `AWS_PROFILE`), and the
DynamoDB table described below.

```bash
cp .env.example .env.local      # set a 32+ byte session secret and an access code
npm install
npm run build
npm start                       # http://localhost:3000
```

`MEDDELIBA_SESSION_SECRET` is required whenever `NODE_ENV=production` (including `next start`);
the app refuses to sign sessions without it rather than falling back to a shared key.

### What the deployment runs on

| Resource         | Name                                                                  |
| ---------------- | --------------------------------------------------------------------- |
| Amplify app      | `meddeliba` (`d1brr9zhnpxhv7`), branch `main`, platform `WEB_COMPUTE` |
| SSR compute role | `meddeliba-amplify-ssr` (DynamoDB, S3 scans, Bedrock invoke)          |
| DynamoDB table   | `meddeliba`, `pk`/`sk`, on-demand                                     |
| Scan bucket      | `meddeliba-scans-847169883901`, private, 30-day expiry on `scans/`    |

Every resource is in `eu-north-1`, the project's assigned Region.

Amplify's SSR compute does not hand the branch environment variables to the running server, so
`next.config.ts` bakes `MEDDELIBA_SESSION_SECRET` and `MEDDELIBA_ACCESS_CODE` in at build time
under separate names, and `lib/config.ts` prefers a real runtime value and falls back to the baked
one. The build log prints `config: session secret set, access code set` without any values, and
`/api/health` reports `present`/`missing` so a deployment can be checked without guessing.

### The DynamoDB table

The whole app stores into one table, `meddeliba`, with a generic `pk`/`sk` key and the record
kept as a JSON string in `d`. Create it once:

```bash
aws dynamodb create-table \
  --table-name meddeliba \
  --attribute-definitions AttributeName=pk,AttributeType=S AttributeName=sk,AttributeType=S \
  --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE \
  --billing-mode PAY_PER_REQUEST
```

### The scan bucket

```bash
aws s3api create-bucket --bucket meddeliba-scans-847169883901 \
  --create-bucket-configuration LocationConstraint=eu-north-1
aws s3api put-public-access-block --bucket meddeliba-scans-847169883901 \
  --public-access-block-configuration \
  'BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true'
```

Set `MEDDELIBA_TABLE` to use a different table name, and `MEDDELIBA_SCANS_BUCKET` for a different
scan bucket. The bucket is private; `/api/scans` streams objects using the server's credentials. The demo network (six pharmacies, three
riders) seeds itself on first request. Locally, credentials come from the environment, a static
profile in `~/.aws/credentials`, or `aws configure export-credentials` when the profile was
created with `aws login`.

The optional `@next/swc-linux-x64-gnu` binary is installed by npm normally; on a very slow
network it can be fetched separately and extracted into `node_modules/@next/swc-linux-x64-gnu`.

### Demo walkthrough

Every role signs in separately, which is the point. Use the reviewer access code at `/sign-in`.

| As            | Do this                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------- |
| Patient       | `/prescriptions/new` → use the sample → confirm the two flagged lines → **Ask nearby pharmacies** |
| Patient       | `/requests/[id]` shows `0/… replied`, then refreshes as stores answer                             |
| Yaba pharmacy | Untick one medicine → **Send my offer**; it quotes 3/4 lines                                      |
| Patient       | **Choose** → **Pay** — the order only moves once the payment action succeeds                      |
| Yaba pharmacy | **Start packing** → **Mark packed, call a rider**                                                 |
| Rider         | **Claim this package** → picked up → start delivery → **Mark delivered**                          |
| Patient       | `/orders/[id]` shows all eight events and **Delivered**                                           |

Set `MEDDELIBA_EXTRACTION=fixture` to skip Bedrock explicitly, or `MEDDELIBA_BEDROCK_MODEL` to
switch model.

## Repository layout

```
app/                 Next.js App Router pages (patient, pharmacy, rider)
components/          Client-side helpers (auto refresh)
lib/                 Domain types, catalogue matching, offers, store, actions, SigV4
lib/auth/            Session tokens, identity directory, route/action guards
lib/domain/          Order lifecycle and authorization rules
lib/aws/sigv4.ts     Dependency-free AWS request signing
tests/               Unit tests for state, pricing, validation, sessions, limits
data/                Drug catalogue and seeded Lagos pharmacy network
docs/                Architecture and extraction contract
public/              Sample prescription used in the demo
```

## Costs

Amplify Hosting and DynamoDB fit inside free-tier allowances for a demo. Bedrock costs a
fraction of a cent per prescription at Haiku pricing — one image and roughly 2,000 output
tokens. The seeded network is six stores and forty drugs, so there is no background job or idle
compute to pay for.

## License

MIT
