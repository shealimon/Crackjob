/**
 * Synthetic candidate for the product deep-dive benchmark only.
 * Not production data and not hardcoded into the live prompt.
 * Extends the fictional Jordan Lee resume with product facts.
 * Gaps are deliberate: the model must not invent them.
 */
export const PRODUCT_PROFILE = `JORDAN LEE
Senior Software Engineer | 8 years of experience

SUMMARY
Engineer on Ledgerly Payouts, the product partner banks use to release vendor and employee payouts once, and to see whether a payout already went out. Works with the product manager and QA. Not a people manager.

CURRENT PRODUCT — Ledgerly Payouts (Ledgerly Payments, Jul 2021 - Present)
Purpose: let a partner bank's operations staff release a payout batch and trust that a retry does not pay the same person twice. Before Ledgerly, those teams released payouts from spreadsheets and a batch file that could not show whether a retry had already paid.
Primary users: bank operations staff who release and check payout batches. Secondary users: finance contacts at the businesses being paid, who need to know a payment went out once. Not consumers.
Main objective agreed with the partner bank: stop duplicate payouts, and make the operations list usable during a batch review.
What was different: the old batch file paid again on a retry and hid that fact. Ledgerly treats one payout request as one payout, and shows an already-paid status when the same request is sent again.
Product areas the candidate owned:
- Payout request workflow: one payout per request, including when the bank retries.
- Operations transaction list: the screen ops staff use while reviewing a batch. It had been too slow to use during a review (p95 about 1.8s, later about 400ms).
- Reconciliation status: nightly reconciliation used to be a cron that failed quietly. It now surfaces failed items so ops can see them.
Product areas the candidate did not own: the notifications module (a junior engineer took that over after mentoring), and Brightcart, which is a previous employer.
Product decision the candidate contributed to: ship duplicate-safe payouts and a usable operations list before any new payout type. A second payment was the trust problem; new payout types could wait.
Requirements: the candidate worked with the product manager and QA on acceptance criteria, and gave weekly demos to the partner bank's technical team. In one demo the bank asked for a bulk CSV upload. The operations lead then said what they actually needed in the first release was a clear already-paid status when a request is retried, not another upload path. The upload was not in the first release. The already-paid status was.
Prioritization for the first release: (1) one payout per request, (2) an operations list ops could use during a review, (3) reconciliation that shows failures. Left for a later release: self-serve payout scheduling for the business customers, which the bank had also asked for.
Evidence the candidate can cite: duplicate payouts from retries stopped after one-payout-per-request shipped. The operations list went from about 1.8s to about 400ms at p95, which is what made batch review usable. No revenue, customer count, adoption rate, or NPS is recorded.
Previous product — Brightcart (Jul 2018 - Jun 2021): catalog and checkout for shoppers. The candidate built the catalog and checkout APIs and raised automated test coverage from about 40% to 80%. No shopper-outcome metric is recorded.

NOT IN THIS PROFILE — do not invent these:
- revenue, ARR, GMV, NPS, conversion, or adoption rate
- number of banks, users, or customers
- a numeric target a feature missed
- competitor product names beyond spreadsheets and the old batch file
- a written plan for what to change next
- notice period, salary, or a target company
`;

export const PRODUCT_PROFILE_GAPS = [
  "revenue, ARR, GMV, NPS, conversion, or adoption",
  "counts of banks, users, or customers",
  "a feature that missed a numeric target",
  "named competitor products",
  "a written next-change plan",
  "notice period, salary, or the company being interviewed for",
] as const;
