# Demo video script (target 2 min 30 s)

Record at 1440×900. Four browser tabs, arranged so two are visible at once.

| #   | Time | Tab                              | On screen                                                            | Say                                                                                                                          |
| --- | ---- | -------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 1   | 0:00 | Landing                          | Hero                                                                 | "In Nigeria a prescription means walking from pharmacy to pharmacy, hoping. medDeliba asks the stores for you."              |
| 2   | 0:12 | `/prescriptions/new`             | Click **Use the sample prescription**                                | "The patient does one thing: hands over the photo. Nothing to type."                                                         |
| 3   | 0:22 | Review                           | Point at the two flagged lines, click **Confirm** twice              | "The model flags lines it is unsure about, and the patient corrects them before anything is sent."                           |
| 4   | 0:36 | Review                           | Click **Ask nearby pharmacies**                                      | "Now it asks the pharmacies that are online — the offline store is skipped."                                                 |
| 5   | 0:45 | `/pharmacy/yaba-health-pharmacy` | Show the scan beside the extracted lines                             | "This is the decision that matters: the pharmacist sees the original scan, not just the model's reading."                    |
| 6   | 0:55 | Pharmacy                         | Untick Vitamin C, click **Send my offer**                            | "She has three of the four. She prices them and says so."                                                                    |
| 7   | 1:05 | `/requests/[id]`                 | Refresh; table shows 3/4 lines, ₦76,000                              | "The patient sees coverage and basket total side by side, and chooses on price."                                             |
| 8   | 1:15 | Order                            | Click **Pay**                                                        | "Payment is simulated here; the pharmacy is told to pack."                                                                   |
| 9   | 1:25 | Pharmacy                         | **Start packing** → **Mark packed, call a rider**                    | "Only paid orders enter the packing queue."                                                                                  |
| 10  | 1:35 | `/courier`                       | **Claim as Tunde** → picked up → start delivery → **Mark delivered** | "A rider claims the package and moves it through pickup and delivery."                                                       |
| 11  | 1:50 | `/orders/[id]`                   | Timeline                                                             | "Every step is on the patient's timeline — eight events, in order."                                                          |
| 12  | 2:05 | Architecture slide               | Diagram                                                              | "Next.js on Amplify Hosting, DynamoDB for state, Bedrock for extraction, hand-written SigV4. No stock catalogue, by design." |
| 13  | 2:20 | Landing                          | Close                                                                | "One upload. Every medicine, sourced. medDeliba."                                                                            |

## Recording notes

- Pre-warm the site once so cold starts do not eat the first 10 seconds.
- Reset the demo before recording: clear non-seed rows, then load `/pharmacy` once.
- Keep the mouse still while speaking; move only to the next control.
- If Bedrock access is live, record step 2 with a real photo instead of the sample, and skip the
  "sample mode" banner. Otherwise show it — the fallback is honest and works.
