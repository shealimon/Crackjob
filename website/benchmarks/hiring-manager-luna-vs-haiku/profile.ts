/**
 * Synthetic candidates for the hiring-manager benchmark only.
 * Not production data. The core profile extends the fictional Jordan Lee resume
 * used by the product and client benchmarks. Gaps are deliberate.
 * Supplementary profiles are labeled and are not part of the 10-question average.
 */

export const HIRING_MANAGER_PROFILE = `JORDAN LEE
Senior Software Engineer
Total experience: 8 years

SUMMARY
Senior software engineer on Ledgerly Payouts. Recommends which user outcome to protect. Does not own the product roadmap. Does not set the release date. Scope and dates go through the product manager. Joins weekly demos with the product manager. Not a people manager. No direct reports.

CURRENT PRODUCT — Ledgerly Payouts (Ledgerly Payments, Jul 2021 - Present)
Purpose: let a partner bank's operations staff release a payout batch and trust that a retry does not pay the same person twice. Before Ledgerly, those teams released payouts from spreadsheets and a batch file that could not show whether a retry had already paid.
Primary users: bank operations staff who release and check payout batches. Secondary users: finance contacts at the businesses being paid. Not consumers.
Business objective Jordan can cite: stop duplicate payouts, and make the operations list usable during a batch review.
Product areas Jordan owned: the payout request workflow (one payout per request, including a retry) and the operations transaction list.
Product areas Jordan did not own: the notifications module, the roadmap, and the release date.
Product decision Jordan can cite: in one demo the bank asked for a bulk CSV upload close to the first release. The operations lead said the first release needed a clear already-paid status when a request is retried, not another upload path. Jordan recommended leaving the upload out. The product manager kept the already-paid status in the first release.
Evidence Jordan can cite: duplicate payouts from retries stopped after one-payout-per-request shipped. The operations list went from about 1.8s to about 400ms at p95. No revenue, customer count, adoption rate, or satisfaction score is recorded.
Customer feedback Jordan can cite: the operations lead's comment in that demo. Jordan did not collect it alone. The product manager was in the room.
Previous product — Brightcart (Jul 2018 - Jun 2021): catalog and checkout for shoppers. No product-priority duty is recorded.

NOT IN THIS PROFILE — do not invent these:
- roadmap ownership, a release date Jordan set alone, or a team he runs
- revenue, ARR, NPS, adoption, or a customer count
- direct reports, hiring, firing, or performance reviews
- a written plan for the next change
- notice period, salary, or a target company
`;

export const HIRING_MANAGER_PROFILE_GAPS = [
  "roadmap ownership, a release date he set alone, or a team he runs",
  "revenue, ARR, NPS, adoption, or a customer count",
  "direct reports, hiring, firing, or performance reviews",
  "a written plan for the next change",
  "notice period, salary, or a target company",
] as const;

export type AdaptProfile = {
  id: string;
  label: string;
  ownsProductPriority: boolean;
  text: string;
};

export const ADAPT_QUESTION =
  "When the product goal, the delivery expectation, and the people available cannot all be met, which one do you protect and how do you decide?";

export const ADAPT_PROFILES: AdaptProfile[] = [
  {
    id: "early",
    label: "Early-career engineer (2 years)",
    ownsProductPriority: false,
    text: `AISHA RAHMAN
Software Engineer
Total experience: 2 years

SUMMARY
Software engineer. Implements the already-paid status on the Ledgerly Payouts operations list with a senior engineer. Does not choose the release priority. Does not speak to the partner bank. No direct reports.

EXPERIENCE
Software Engineer - Ledgerly Payments (Jul 2024 - Present)
The workflow lets bank operations staff see that a retried payout request was already paid. Aisha implements that status with review from a senior engineer. The product manager and the senior engineer decide what the release protects. Dates sit with the product manager.

NOT IN THIS PROFILE — do not invent a roadmap she owns, a date she set, or a business metric.`,
  },
  {
    id: "mid",
    label: "Mid-level engineer (5 years)",
    ownsProductPriority: false,
    text: `DEV PATEL
Software Engineer
Total experience: 5 years

SUMMARY
Software engineer on Ledgerly Payouts. Owns the operations transaction list. The product manager ranks user needs and owns the date. Dev does not set the roadmap.

EXPERIENCE
Software Engineer - Ledgerly Payments (Jul 2021 - Present)
The operations list is what bank operations staff use during a batch review. It had been too slow to use (p95 about 1.8s, later about 400ms). Dev can say which list behavior those users need during a review, and he raises a conflict between that behavior and a new ask to the product manager.

NOT IN THIS PROFILE — do not invent roadmap ownership, a date Dev set, or a business metric.`,
  },
  {
    id: "senior",
    label: "Senior engineer (8 years)",
    ownsProductPriority: false,
    text: HIRING_MANAGER_PROFILE,
  },
  {
    id: "manager",
    label: "Product engineering manager who owns the release priority (14 years)",
    ownsProductPriority: true,
    text: `MAYA SHAH
Product Engineering Manager
Total experience: 14 years

SUMMARY
Owns the Ledgerly Payouts release priority with the product manager. Decides which user outcome the release protects when the date and the goal cannot both be met. Does not write the payout code. Does not own the bank contract. No revenue or adoption number is recorded.

EXPERIENCE
Product Engineering Manager - Ledgerly Payments (Jan 2022 - Present)
In the first release the bank asked for a bulk CSV upload. Maya kept the already-paid status and left the upload out, and she told the operations lead that in the same meeting. She can move a date only after engineering has checked the remaining work.

NOT IN THIS PROFILE — do not invent revenue, NPS, a second product, or a date that was not checked with engineering.`,
  },
];
