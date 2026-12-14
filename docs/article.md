# medDeliba: a prescription is not a shopping list

*Upload a photo of a prescription. Get every medicine on it, from pharmacies that actually have
it, without walking between stores.*

**Category: `#social-good`**

## The problem I kept running into

In Nigeria, getting a prescription filled is a hunt. A patient leaves the clinic holding paper
and no information: not which pharmacy stocks what, not what anything costs, and not whether the
four drugs on the page exist under one roof anywhere in the city.

Stock is fragmented across thousands of small, independent medicine stores. The odds that one
store happens to have every item on a four-drug prescription are low, so the patient walks from
store to store, spending a day and transport money on medicines that should have been started
yesterday. Some give up and start a partial course. That is how resistance and relapse begin.

The obvious product idea is a pharmacy marketplace: sign stores up, have them upload their
stock, show a searchable catalogue. I have watched that idea fail. Walk-in customers drain
shelves minute to minute, so any catalogue is wrong by lunchtime, and no owner will maintain a
dashboard for a platform that has not yet brought them a single customer. The catalogue is the
product's promise and its single point of failure.

## The insight the product is built on

**medDeliba never claims to know what is on a shelf.** It asks the pharmacist standing in front
of it, for this prescription, right now.

That one decision removes the largest reason pharmacy platforms die. There is no inventory to
maintain, nothing to keep in sync, and no stale price to apologise for. The price a patient
compares is the price a pharmacist typed moments ago, for the specific drugs on the scan in front
of them.

## The flow

The patient does exactly one thing: photographs the prescription.

1. **AI reads the scan.** A vision model on Amazon Bedrock extracts each drug, strength, form and
   quantity, plus anything it cannot read. Lines with low confidence are flagged for the patient
   to correct before anything leaves the device.
2. **Nearby online pharmacies are asked.** Each store receives the extracted list *and the
   original scan*, so the pharmacist dispenses against the prescription rather than the model's
   reading. Stores answer line by line: have it, quantity, price — or not.
3. **The patient compares.** One table shows store × coverage × basket total. Nobody has to guess
   who is cheapest, or who can actually fill the whole course.
4. **Checkout, packing, delivery.** The patient pays, the pharmacy packs, a rider claims the
   package, and the order status updates on the patient's timeline in real time.

Partial coverage is a first-class case, not an error: if the best store can only fill three of
four lines, the patient sees "3/4 lines" and can place a second order for the remainder.

## Architecture

- **Next.js 16 (App Router) on AWS Amplify Hosting**, server-rendered. The patient, pharmacy and
  rider surfaces are one deploy.
- **Amazon DynamoDB** behind a small hand-written client (`lib/dynamo.ts`). Amplify SSR compute
  can serve two requests from different instances, so nothing lives in process memory. Entities
  are stored as single items with generic `pk`/`sk` keys, plus index rows that turn each screen
  into one query.
- **Amazon Bedrock** for extraction, called server-side only, so credentials never reach the
  browser. When model access is unavailable the app falls back to a clearly-labelled sample
  prescription instead of pretending.
- **Hand-written SigV4** (`lib/aws/sigv4.ts`) instead of the AWS SDK. One signer covers Bedrock
  and DynamoDB, resolves the same credentials locally and in Lambda, and keeps the bundle small.
- **Simulated payment behind a provider seam.** A gateway integration is not the risk worth taking
  in a three-minute demo; Paystack drops in behind the same action.

## What I learned building it

The hard part was not the AI. It was designing the data model around a *question* rather than a
*record*: `requests` are broadcast, `request_recipients` track who was asked, and `offers` are
per-request answers. There is no stock table, because there is no stock truth to store.

The second lesson was about honesty in AI products. Extraction will be wrong sometimes, so the
product must make the original scan available at every decision point and label uncertainty
loudly. A pharmacist who catches a misread drug is the system working, not failing.

## Try it

- Live: *deployed on AWS Amplify Hosting*
- Source: https://github.com/Bapper-Ik/meddeliba-hackathon

Built for the **Amplify Your Ideas** hackathon, using the AWS Agent Toolkit Amplify skill to
drive the Hosting deployment.
