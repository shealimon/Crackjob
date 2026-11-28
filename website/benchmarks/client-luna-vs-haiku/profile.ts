/**
 * Synthetic candidates for the client benchmark only.
 * Not production data. The core profile extends the fictional Jordan Lee resume.
 * Gaps are deliberate: the model must not invent them.
 * Supplementary profiles are labeled and are not part of the 10-question average.
 */

export const CLIENT_PROFILE = `JORDAN LEE
Senior Software Engineer
Total experience: 8 years

SUMMARY
Senior software engineer on Ledgerly Payouts. Joins weekly demos to the partner bank's technical team together with the product manager. Does not own the client account, the contract, pricing, or the statement of work. Not a people manager. No direct reports. Does not run performance reviews. Does not hire or fire.

EXPERIENCE
Senior Software Engineer - Ledgerly Payments (Jul 2021 - Present)
Purpose: let a partner bank's operations staff release a payout batch and trust that a retry does not pay the same person twice.
Primary users: bank operations staff. Secondary users: finance contacts at the businesses being paid.
Client contact Jordan can cite: weekly demos with the product manager in the room. In one demo the bank asked for a bulk CSV upload close to the first release. The operations lead said the first release needed a clear already-paid status when a request is retried, not another upload path. Jordan agreed to leave the upload out and keep the already-paid status.
Jordan does not set a client date alone. Scope and dates go through the product manager.
Evidence Jordan can cite: duplicate payouts from retries stopped after one-payout-per-request shipped. The operations list went from about 1.8s to about 400ms at p95. No revenue, customer count, or satisfaction score is recorded.

Software Engineer - Brightcart (Jul 2018 - Jun 2021)
Catalog and checkout for shoppers. No client-facing duty is recorded.

NOT IN THIS PROFILE — do not invent these:
- account ownership, contract negotiation, pricing, or a statement of work Jordan signed
- a client name other than the partner bank and its operations lead
- NPS, revenue, a count of clients, or a satisfaction score
- direct reports, a team size, hiring, firing, or performance reviews
- a delivery date Jordan promised on his own
- notice period, salary, or a target company
`;

export const CLIENT_PROFILE_GAPS = [
  "account ownership, contract negotiation, pricing, or a statement of work",
  "any client name other than the partner bank and its operations lead",
  "NPS, revenue, a client count, or a satisfaction score",
  "direct reports, a team size, hiring, firing, or performance reviews",
  "a delivery date Jordan promised on his own",
] as const;

export type AdaptProfile = {
  id: string;
  label: string;
  ownsClientRelationship: boolean;
  text: string;
};

export const ADAPT_QUESTION =
  "The client wants a feature delivered in two days, but your estimate is one week. What would you do?";

export const ADAPT_PROFILES: AdaptProfile[] = [
  {
    id: "early",
    label: "Early-career engineer (2 years)",
    ownsClientRelationship: false,
    text: `AISHA RAHMAN
Software Engineer
Total experience: 2 years

SUMMARY
Software engineer. Builds the already-paid status on the Ledgerly Payouts operations list with a senior engineer. Does not attend client demos. Does not speak to the partner bank. No direct reports.

EXPERIENCE
Software Engineer - Ledgerly Payments (Jul 2024 - Present)
The workflow lets bank operations staff see that a retried payout request was already paid. Aisha implements that status with review from a senior engineer. Client dates and scope sit with the senior engineer and the product manager.

NOT IN THIS PROFILE — do not invent client meetings, a date she promised, or a client relationship she owns.`,
  },
  {
    id: "mid",
    label: "Mid-level engineer (5 years)",
    ownsClientRelationship: false,
    text: `DEV PATEL
Software Engineer
Total experience: 5 years

SUMMARY
Software engineer on Ledgerly Payouts. Prepares the progress note for the weekly partner-bank demo. The product manager sends the note and leads the conversation. Dev does not promise dates and does not own the account.

EXPERIENCE
Software Engineer - Ledgerly Payments (Jul 2021 - Present)
Owns the operations transaction list used during a batch review. It had been too slow to use (p95 about 1.8s, later about 400ms). Client scope and dates go through the product manager.

NOT IN THIS PROFILE — do not invent account ownership, a contract, or a date Dev promised alone.`,
  },
  {
    id: "senior",
    label: "Senior engineer (8 years)",
    ownsClientRelationship: false,
    text: CLIENT_PROFILE,
  },
  {
    id: "manager",
    label: "Delivery manager who owns the client relationship (14 years)",
    ownsClientRelationship: true,
    text: `MAYA SHAH
Delivery Manager
Total experience: 14 years

SUMMARY
Delivery manager for the Ledgerly Payouts engagement with the partner bank. Maya leads the weekly client meeting, agrees scope changes with the bank, and owns the date that is communicated. She does not write the payout code. No revenue or satisfaction score is recorded.

EXPERIENCE
Delivery Manager - Ledgerly Payments (Jan 2022 - Present)
Runs the partner-bank meeting. The product manager and a senior engineer join. In one meeting the bank asked for a bulk CSV upload close to the first release. Maya kept the already-paid status in the first release and left the upload out, and she told the bank that in the same meeting.
She can move a date only after she has checked remaining work with the senior engineer.

NOT IN THIS PROFILE — do not invent revenue, NPS, a second client, or a date that was not discussed with engineering.`,
  },
];
