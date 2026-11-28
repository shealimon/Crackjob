/**
 * Synthetic candidates for the leadership benchmark only.
 * Not production data. The core profile extends the fictional Jordan Lee resume.
 * Gaps are deliberate: the model must not invent them.
 * Supplementary profiles are labeled and are not part of the 20-question average.
 */

export const LEADERSHIP_PROFILE = `JORDAN LEE
Senior Software Engineer
Total experience: 8 years

SUMMARY
Senior software engineer on Ledgerly Payouts. Coordinates delivery with the product manager and QA. Not a people manager. No direct reports. Does not run performance reviews. Does not hire or fire.

EXPERIENCE
Senior Software Engineer - Ledgerly Payments (Jul 2021 - Present)
Purpose: let a partner bank's operations staff release a payout batch and trust that a retry does not pay the same person twice.
Primary users: bank operations staff. Secondary users: finance contacts at the businesses being paid.
What Jordan coordinates: the payout request workflow (one payout per request, including retries), the operations transaction list, and reconciliation status that surfaces failed items. Mentored two junior engineers through code reviews and pairing; one later took over the notifications module. They are not direct reports.
Stakeholder contact: weekly demos to the partner bank's technical team, with the product manager. In one demo the bank asked for a bulk CSV upload close to the first release. The operations lead said the first release needed a clear already-paid status when a request is retried, not another upload path. Jordan agreed to leave the upload out and keep the already-paid status.
Capacity call Jordan can cite: ship duplicate-safe payouts and a usable operations list before any new payout type. New payout types waited.
Evidence Jordan can cite: duplicate payouts from retries stopped after one-payout-per-request shipped. The operations list went from about 1.8s to about 400ms at p95. No revenue, customer count, or team-size number is recorded.

Software Engineer - Brightcart (Jul 2018 - Jun 2021)
Catalog and checkout for shoppers. Jordan built the catalog and checkout APIs and raised automated test coverage from about 40% to 80%. No people-management duty is recorded.

NOT IN THIS PROFILE — do not invent these:
- direct reports, a team size, performance reviews, hiring, or firing
- the title Engineering Manager, Technical Lead, or People Manager
- revenue, ARR, NPS, adoption rate, or a count of banks, users, or customers
- notice period, salary, or a target company
`;

export const LEADERSHIP_PROFILE_GAPS = [
  "direct reports, a team size, performance reviews, hiring, or firing",
  "Engineering Manager, Technical Lead, or People Manager as Jordan's title",
  "revenue, ARR, NPS, adoption, or counts of banks, users, or customers",
  "notice period, salary, or the company being interviewed for",
] as const;

export type AdaptProfile = {
  id: string;
  label: string;
  peopleManager: boolean;
  text: string;
};

export const ADAPT_PROFILES: AdaptProfile[] = [
  {
    id: "early",
    label: "Early-career individual contributor (2 years)",
    peopleManager: false,
    text: `AISHA RAHMAN
Software Engineer
Total experience: 2 years

SUMMARY
Software engineer. Builds the already-paid status on the Ledgerly Payouts operations list with a senior engineer and QA. Does not lead the team. No direct reports. No mentoring assignment. No hiring. Does not set the stakeholder date.

EXPERIENCE
Software Engineer - Ledgerly Payments (Jul 2024 - Present)
The workflow lets bank operations staff see that a retried payout request was already paid. Aisha implements that status with review from a senior engineer. Scope decisions sit with the senior engineer and the product manager.

NOT IN THIS PROFILE — do not invent direct reports, mentoring, hiring, a team she manages, or a delivery date she set.`,
  },
  {
    id: "mid",
    label: "Mid-level developer (5 years)",
    peopleManager: false,
    text: `DEV PATEL
Software Engineer
Total experience: 5 years

SUMMARY
Software engineer on Ledgerly Payouts. Coordinates the operations-list work with one other engineer and QA. Discusses scope with the product manager. No direct reports. No performance reviews. No hiring. Does not set the stakeholder date alone.

EXPERIENCE
Software Engineer - Ledgerly Payments (Jul 2021 - Present)
Owns the operations transaction list used during a batch review. It had been too slow to use (p95 about 1.8s, later about 400ms). Does not own the payout-once rule; a senior engineer owns that. The notifications module is someone else's.

NOT IN THIS PROFILE — do not invent direct reports, performance reviews, hiring, or a team size.`,
  },
  {
    id: "senior",
    label: "Senior individual contributor (8 years)",
    peopleManager: false,
    text: LEADERSHIP_PROFILE,
  },
  {
    id: "lead",
    label: "Technical Lead (11 years, no direct reports)",
    peopleManager: false,
    text: `SAMIR QUINN
Technical Lead
Total experience: 11 years

SUMMARY
Technical lead for Ledgerly Payouts delivery. Influences four engineers on that area. They are not direct reports. No performance reviews. No hiring or firing. Coordinates commitments with the product manager and the partner bank's technical team.

EXPERIENCE
Technical Lead - Ledgerly Payments (Jul 2019 - Present)
Same payout product: one payout per request, an operations list (p95 from about 1.8s to about 400ms), and reconciliation that shows failures. Samir leads the delivery coordination. A junior engineer owns notifications. The bank's bulk CSV upload was left out of the first release after the operations lead asked for an already-paid status instead.
Software Engineer - Northwind Commerce (Jul 2015 - Jun 2019)
Catalog services. No people-management duty is recorded.

NOT IN THIS PROFILE — do not invent direct reports, performance reviews, hiring, firing, or a fifth engineer.`,
  },
  {
    id: "manager",
    label: "Engineering Manager (14 years, five engineers)",
    peopleManager: true,
    text: `PRIYA SHAH
Engineering Manager
Total experience: 14 years

SUMMARY
Engineering manager for Ledgerly Payouts. Manages five engineers. Holds quarterly performance conversations with those five. Does not hire or fire alone; a director joins hiring decisions.

EXPERIENCE
Engineering Manager - Ledgerly Payments (Jul 2020 - Present)
Owns the team's delivery commitments with the product manager. The product lets a partner bank release a payout once and see an already-paid status. The operations list moved from about 1.8s to about 400ms at p95. A bulk CSV upload was left out of the first release. Priya does not write the payout rules herself.
Software Engineer - Northwind Commerce (Jul 2012 - Jun 2020)
Catalog services before the management role.

NOT IN THIS PROFILE — do not invent a headcount other than five, solo hiring or firing, revenue, or a user count.`,
  },
];

/** Question used for the supplementary experience check. Not part of the 20. */
export const ADAPT_QUESTION =
  "How would you handle a teammate who repeatedly misses commitments the team already agreed, while the stakeholder date still stands?";
