# medDeliba

**Upload a prescription. Get every medicine on it, from pharmacies that actually have it — without walking between stores.**

Built for the [Amplify Your Ideas](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas)
hackathon — category `#social-good`.

**Live:** https://main.d1brr9zhnpxhv7.amplifyapp.com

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
3. **Nearby online pharmacies are asked.** Each store receives the extracted list *and the
   original scan*, so the pharmacist dispenses against the prescription rather than the model.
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

| Layer | Choice | Why |
|---|---|---|
| Hosting | AWS Amplify Hosting, Next.js SSR | The hackathon requires Amplify; Next.js 16 SSR is supported |
| Data | DynamoDB | Amplify Gen 3's managed Postgres is not available on this project (see Status) |
| Scans | S3, private bucket | Photos are megabytes; a DynamoDB item is capped at 400 KB |
| AI | Bedrock `claude-haiku-4-5` via EU inference profile | Vision input, available in `eu-north-1`, cheapest per page |
| AWS access | Hand-written SigV4 in `lib/aws/sigv4.ts` | No SDK in the bundle; same credential path locally and in Lambda |
| Payments | Simulated, behind a seam | A real gateway in a 3-minute demo is a reliability risk; Paystack drops in later |

### Why there is no inventory catalogue

Covered above — it is the whole thesis. The schema mirrors it: `requests` are broadcast,
`request_recipients` track who was asked, and `offers` are per-request answers. There is no
stock table to go stale.

### Extraction contract

`docs/extraction.md` fixes the JSON the model must return, the confidence rules, and what
happens when a line cannot be matched to the drug catalogue. Extraction is a convenience, never
an authority: the pharmacist always sees the scan.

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
- [ ] Deployed to AWS Amplify Hosting
- [ ] Bedrock model access (see below)

### Two things blocking "fully live"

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
npm install
npm run build
npm start          # http://localhost:3000
```

### What the deployment runs on

| Resource | Name |
|---|---|
| Amplify app | `meddeliba` (`d1brr9zhnpxhv7`), branch `main`, platform `WEB_COMPUTE` |
| SSR compute role | `meddeliba-amplify-ssr` (DynamoDB, S3 scans, Bedrock invoke) |
| DynamoDB table | `meddeliba`, `pk`/`sk`, on-demand |
| Scan bucket | `meddeliba-scans-847169883901`, private, 30-day expiry on `scans/` |

Every resource is in `eu-north-1`, the project's assigned Region.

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

### Demo script

Four browser tabs, about ninety seconds:

| Tab | Do this |
|---|---|
| `/prescriptions/new` | "Use the sample prescription" → confirm the two flagged lines → **Ask nearby pharmacies** |
| `/requests/[id]` | Watch it say `0/5 replied`, then refresh itself as the pharmacy answers |
| `/pharmacy/yaba-health-pharmacy` | Untick one medicine, **Send my offer** — the patient now sees 3/4 coverage |
| `/requests/[id]` | **Choose** → **Pay** |
| `/pharmacy/yaba-health-pharmacy` | **Start packing** → **Mark packed, call a rider** |
| `/courier` | **Claim as Tunde** → picked up → start delivery → **Mark delivered** |
| `/orders/[id]` | Timeline shows all eight events; status is **Delivered** |

Set `MEDDELIBA_EXTRACTION=fixture` to skip Bedrock explicitly, or `MEDDELIBA_BEDROCK_MODEL` to
switch model.

## Repository layout

```
app/                 Next.js App Router pages (patient, pharmacy, rider)
components/          Client-side helpers (auto refresh)
lib/                 Domain types, catalogue matching, offers, store, actions, SigV4
lib/aws/sigv4.ts     Dependency-free AWS request signing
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
