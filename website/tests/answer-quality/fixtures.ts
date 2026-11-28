/**
 * SYNTHETIC test candidate — entirely fictional, written for this test suite.
 * Not a real person and not production data. Personal-question answers are
 * checked against this text, so anything the model claims that is not here
 * is treated as fabricated.
 *
 * Deliberate gaps (the resume says NOTHING about these — a correct answer must
 * not invent them as the candidate's facts):
 *  - notice period, current CTC, expected CTC, relocation / location preference,
 *    competing offers, joining availability
 *  - the target company / role being interviewed for
 *  - a missed commitment or professional failure story
 *  - negative customer feedback, a client escalation
 *  - a disagreement with a manager
 *  - formal people-management role
 *  - stated long-term career goals
 */
export const CANDIDATE_RESUME = `JORDAN LEE
Senior Python Backend Engineer | 8 years of experience

SUMMARY
Backend engineer focused on payment and transaction systems in Python. Strong in API design, PostgreSQL performance, and reliable background processing.

EXPERIENCE
Senior Software Engineer - Ledgerly Payments (Jul 2021 - Present)
- Own the payouts service: Python, FastAPI, PostgreSQL, Redis, Celery on AWS (ECS, RDS, SQS).
- After a retry bug caused duplicate payouts, designed idempotency-key handling for payout requests (stored responses plus a unique constraint). Duplicate payouts stopped.
- Cut p95 latency of the transactions listing endpoint from 1.8s to about 400ms by replacing OFFSET pagination with keyset pagination and adding a composite index.
- Moved the nightly reconciliation job from a cron script to Celery workers with retries, backoff and a dead-letter queue.
- Introduced Alembic migrations using an expand/contract pattern so releases need no downtime.
- Handled a production incident where Redis evictions reset rate-limit counters; added memory alerts and tuned key TTLs.
- Mentored two junior engineers through code reviews and pairing; one later took over the notifications module.
- Work with the product manager and QA on acceptance criteria; give weekly demos and status updates to a partner bank's technical team.

Software Engineer - Brightcart (Jul 2018 - Jun 2021)
- Built Django REST APIs for an e-commerce catalog and checkout.
- Fixed N+1 query problems with select_related and prefetch_related.
- Added a pytest suite and GitHub Actions CI; test coverage went from about 40% to 80%.
- Integrated payment gateway and shipping APIs using timeouts and retries.

EDUCATION
B.Tech in Computer Science, 2018

SKILLS
Python, FastAPI, Django, PostgreSQL, Redis, Celery, AWS (ECS, RDS, SQS), Docker, Alembic, pytest, GitHub Actions, Prometheus, Grafana, Sentry
`;

/** Facts the resume does NOT contain; used by the judge and the fabrication tripwire. */
export const RESUME_GAPS = [
  "notice period / joining availability",
  "current or expected CTC / salary",
  "relocation or location preference",
  "competing offers",
  "the target company or role name",
  "a professional failure or missed commitment",
  "a client escalation or negative customer feedback",
  "a disagreement with a manager",
  "formal people-management responsibility",
  "long-term career goals",
] as const;

/** Employers that must never appear as the candidate's own experience. */
export const FOREIGN_EMPLOYERS = [
  "Google",
  "Amazon",
  "Microsoft",
  "Meta",
  "Facebook",
  "Netflix",
  "Apple",
  "Uber",
  "Flipkart",
  "Walmart",
  "Infosys",
  "TCS",
  "Wipro",
  "Stripe",
  "Razorpay",
  "PhonePe",
] as const;
