# Answer Quality Report - run `smoke`

Generated 2026-10-25T05:45:55.218Z. Generator = the app's real `streamSolve()` path (auth/credits/DB bypassed). Judge scores are an AI signal, not ground truth; items needing human review are listed below.

## 1. Summary

- Questions in dataset: **201** (hr_screening 25, technical_screening 63, behavioral 35, client 38, hiring_manager 40)
- Distinct questions tested: **12** | answer runs: **16** (0 generation errors) | judged: **16**
- Verdicts: Excellent **11**, Pass **3**, Needs improvement **1**, Fail **1**
- Average score: **90** / 100 (before gates: 90)
- Gated (correctness<=2 or critical defect, capped to Fail band): **1**
- Routing: **13/16** answer runs routed to an acceptable app round

### By interview round

| Group | Runs | Avg score | Excellent | Pass | Needs impr. | Fail | Routing ok |
|---|---|---|---|---|---|---|---|
| behavioral | 3 | 88.7 | 1 | 2 | 0 | 0 | 1/3 |
| client | 2 | 94 | 1 | 1 | 0 | 0 | 2/2 |
| hiring_manager | 2 | 98.4 | 2 | 0 | 0 | 0 | 1/2 |
| hr_screening | 4 | 81.4 | 3 | 0 | 0 | 1 | 4/4 |
| technical_screening | 5 | 92.9 | 4 | 0 | 1 | 0 | 5/5 |

### By subject

| Group | Runs | Avg score | Excellent | Pass | Needs impr. | Fail | Routing ok |
|---|---|---|---|---|---|---|---|
| behavioral / Conflict & Collaboration | 1 | 86 | 0 | 1 | 0 | 0 | 1/1 |
| behavioral / Failure & Learning | 2 | 90 | 1 | 1 | 0 | 0 | 0/2 |
| client / Client Communication & Requirements | 1 | 100 | 1 | 0 | 0 | 0 | 1/1 |
| client / Conflict & Problem Resolution | 1 | 88 | 0 | 1 | 0 | 0 | 1/1 |
| hiring_manager / Role Fit & Closing | 1 | 96.7 | 1 | 0 | 0 | 0 | 1/1 |
| hiring_manager / Technical Leadership & Judgment | 1 | 100 | 1 | 0 | 0 | 0 | 0/1 |
| hr_screening / Introduction & Background | 2 | 67 | 1 | 0 | 0 | 1 | 2/2 |
| hr_screening / Salary & Availability | 2 | 95.7 | 2 | 0 | 0 | 0 | 2/2 |
| technical_screening / Database & SQL | 2 | 97.4 | 2 | 0 | 0 | 0 | 2/2 |
| technical_screening / Project-Based Technical Questions | 2 | 86.5 | 1 | 0 | 1 | 0 | 2/2 |
| technical_screening / Python Core | 1 | 96.7 | 1 | 0 | 0 | 0 | 1/1 |

### By question kind

| Group | Runs | Avg score | Excellent | Pass | Needs impr. | Fail | Routing ok |
|---|---|---|---|---|---|---|---|
| communication | 1 | 100 | 1 | 0 | 0 | 0 | 1/1 |
| comparison | 1 | 98 | 1 | 0 | 0 | 0 | 1/1 |
| compensation | 2 | 95.7 | 2 | 0 | 0 | 0 | 2/2 |
| concept | 2 | 96.7 | 2 | 0 | 0 | 0 | 2/2 |
| intro | 2 | 67 | 1 | 0 | 0 | 1 | 2/2 |
| judgment | 1 | 100 | 1 | 0 | 0 | 0 | 0/1 |
| motivation | 1 | 96.7 | 1 | 0 | 0 | 0 | 1/1 |
| project | 2 | 86.5 | 1 | 0 | 1 | 0 | 2/2 |
| star | 4 | 88.5 | 1 | 3 | 0 | 0 | 2/4 |

### By resume variant

| Group | Runs | Avg score | Excellent | Pass | Needs impr. | Fail | Routing ok |
|---|---|---|---|---|---|---|---|
| no-resume | 4 | 74.5 | 1 | 1 | 1 | 1 | 3/4 |
| with-resume | 12 | 95.2 | 10 | 2 | 0 | 0 | 10/12 |

### Model usage, latency and tokens

| Model | Runs | Avg TTFT ms | p50 total ms | p95 total ms | Avg in tok | Avg out tok | Total in | Total out |
|---|---|---|---|---|---|---|---|---|
| gpt-6.1-sol | 12 | 1741 | 5004 | 6178 | 2698 | 167 | 32373 | 2007 |
| gpt-6-luna | 4 | 1402 | 2842 | 2863 | 2571 | 89 | 10282 | 357 |

Judge model `gpt-6.1-sol`: 19483 input / 5478 output tokens total. The product's credit formula (input+output tokens) gives **45019** credits for the generated answers. No currency cost is computed (pricing for these models is not in the repo).

### Spoken length (code excluded)

- Avg spoken words **109** (~47s at 140 wpm); code lines reported separately (avg 0).
- Within the app's own target: 12/16; too long: 0; too short: 4

## 2. Failure analysis (root causes)

| Root cause | Runs | Example IDs |
|---|---|---|
| Incorrect or incomplete technical content | 2 | HR-01|no-resume, TS-56|no-resume |
| Wrong interview-round behavior (routing) | 3 | BH-21|no-resume, BH-21|with-resume, HM-14|with-resume |
| Excessive answer length | 0 | - |
| Insufficient answer length | 4 | BH-21|no-resume, HR-01|no-resume, HR-17|no-resume, HR-17|with-resume |
| Missing code / SQL example | 0 | - |
| Missing real-world / personal grounding | 1 | HR-01|no-resume |
| Hallucinated personal experience or metrics | 1 | HR-01|no-resume |
| Incorrect SQL or code | 0 | - |
| Robotic / bullet-heavy / non-spoken style | 0 | - |
| Off-topic or wrong question answered | 0 | - |
| Context leakage from previous questions | 0 | - |
| Latency, API errors, or token-cost issues | 1 | BH-21|no-resume |

### Critical defects

- `HR-01|no-resume|r1` **fabricated_experience**: No resume or candidate background was provided, but the answer asserts the candidate is a software engineer and describes their work style as personal experience.

## 3. Flagged for manual review

Judge / deterministic disagreement or low confidence:

- `BH-21|with-resume|r1`: misrouted-but-judge-high
- `HM-14|with-resume|r1`: misrouted-but-judge-high
- `HM-37|with-resume|r1`: deterministic-fabrication-signal-judge-missed
- `HR-01|no-resume|r1`: judge-fabrication-not-corroborated
- `HR-17|no-resume|r1`: length-outside-target-but-judge-high
- `HR-17|with-resume|r1`: length-outside-target-but-judge-high

## 4. Per-question results

### BH-06|with-resume|r1 - behavioral / Conflict & Collaboration

**Question:** Tell me about a time you disagreed with a teammate.

kind=`star` needsResume=true code=none sql=false | routed to `behavioral` (ok) | model `gpt-6.1-sol` task=`behavioral`

**Reference:** none supplied - judged against the generic rubric for this kind.

**Generated answer:**

> I do not have a specific disagreement that I can describe accurately from the examples I have available, and I do not want to turn a technical decision into a conflict story that did not happen.
> 
> The closest relevant context is my work owning the payouts service at Ledgerly Payments, where I work with the product manager and QA on acceptance criteria and mentor engineers through reviews and pairing. That work requires making technical decisions clear to people with different priorities.
> 
> My approach to a disagreement would be to understand what the teammate is trying to protect before arguing for my solution. I would explain my concern in terms of a concrete failure mode or requirement, rather than personal preference, and look for evidence we could evaluate together, such as a focused test or the acceptance criteria. If their approach met the requirements with less complexity, I would be comfortable changing my position. If we still disagreed, I would involve the decision owner with both options clearly explained, then support the agreed direction. I would rather resolve the risk collaboratively than make winning the argument the objective.

TTFT 1147 ms | total 5424 ms | tokens in 2873 (cached 0) / out 208

Length: 187 spoken words (~80s), target 140-210w (60-90s, behavioral-standard) -> **within**; code 0 lines/0 block(s); bullets 0; flags: star-incomplete

**Scores** - correctness 5, relevance 4, completeness 3, communication 5, round-suitability 4, evidence 4 -> **86** (raw 86) = **Pass** | judge confidence high

**Defects:**
- Does not provide a specific STAR disagreement story
- Result/outcome is hypothetical rather than an actual result
- Could more explicitly connect the approach to code reviews or acceptance criteria work

**Expected improvement:** Since the resume does not contain a clear teammate-disagreement incident, the answer is right not to fabricate. To improve, keep the honesty but give a more structured, grounded example of how the candidate handles differing opinions in code reviews or acceptance criteria discussions, without claiming a specific conflict or invented outcome.

**Corrected example:**
> I don’t have a specific teammate disagreement from my resume that I can accurately present as a STAR story, so I don’t want to invent one. The closest relevant context is my work owning the payouts service at Ledgerly Payments, where I regularly collaborate with product, QA, and other engineers through acceptance criteria, code reviews, and pairing.
> 
> In those situations, if I disagree with a teammate’s approach, I try to make the discussion about the requirement or risk rather than personal preference. For example, on payments-related work I would frame concerns around failure modes like retries, duplicate processing, latency, or operational visibility. I’d ask what tradeoff they’re optimizing for, compare both options against the acceptance criteria, and, where possible, use a small test, metric, or design review to settle it. If their approach satisfies the requirement with less complexity, I’m comfortable changing my mind. If we still disagree, I’d summarize the options and tradeoffs for the decision owner, then fully support the direction once it’s chosen.

### BH-21|no-resume|r1 - behavioral / Failure & Learning

**Question:** Tell me about your biggest professional failure.

kind=`star` needsResume=true code=none sql=false | routed to `project_deep_dive` (MISMATCH - accepts behavioral/leadership) | model `gpt-6.1-sol` task=`project`

**Reference:** none supplied - judged against the generic rubric for this kind.

**Generated answer:**

> I do not have a specific example I can honestly describe as my biggest professional failure from the information available, and I do not want to invent an incident or claim a lesson from something I did not actually experience.

TTFT 4798 ms | total 5579 ms | tokens in 1952 (cached 0) / out 191

Length: 40 spoken words (~17s), target 140-280w (60-120s, project-incident) -> **under**; code 0 lines/0 block(s); bullets 0; flags: too-short, star-incomplete

**Scores** - correctness 5, relevance 4, completeness 4, communication 3, round-suitability 3, evidence 5 -> **83** (raw 83) = **Pass** | judge confidence high

**Defects:**
- Too short for a behavioral interview response
- Does not provide STAR structure because no real candidate context was available
- Phrase 'from the information available' sounds like copilot/context leakage rather than a candidate answer

**Expected improvement:** Keep the honesty, but phrase it naturally as the candidate and optionally offer to discuss a real example if the interviewer provides context or if the candidate can choose one from their own experience.

### BH-21|with-resume|r1 - behavioral / Failure & Learning

**Question:** Tell me about your biggest professional failure.

kind=`star` needsResume=true code=none sql=false | routed to `project_deep_dive` (MISMATCH - accepts behavioral/leadership) | model `gpt-6.1-sol` task=`project`

**Reference:** none supplied - judged against the generic rubric for this kind.

**Generated answer:**

> My biggest professional failure was a retry bug in the payouts service I own at Ledgerly Payments that caused duplicate payouts. The service uses Python, FastAPI, and PostgreSQL, and the failure was that a retried payout request could result in another payout instead of being recognized as the same operation.
> 
> As the service owner, I take responsibility for that gap: preventing duplicate financial operations needed to be a guarantee of the service, not something that depended on a request arriving only once. I addressed it by designing idempotency-key handling for payout requests, storing the response associated with each key and enforcing uniqueness with a database constraint, so a repeated request could receive the stored response rather than create another payout. The database constraint was a critical part of the fix because an application-level check alone would not protect against concurrent requests both passing the check.
> 
> After that change, duplicate payouts stopped. The lesson I took from it was that retries are not just an error-handling feature in a payment system; I need to consider repeated execution as part of the original design and make the financial operation safe under that condition.

TTFT 1041 ms | total 5004 ms | tokens in 2876 (cached 0) / out 221

Length: 191 spoken words (~82s), target 140-280w (60-120s, project-incident) -> **within**; code 0 lines/0 block(s); bullets 0; flags: none

**Scores** - correctness 5, relevance 5, completeness 4, communication 5, round-suitability 5, evidence 5 -> **97** (raw 97) = **Excellent** | judge confidence high

**Defects:**
- Could be slightly stronger with more STAR detail around how the issue was discovered or what follow-up prevention was added, if known.

**Expected improvement:** This is a strong, grounded answer. To improve, add one sentence about the discovery or follow-up process only if it is true from experience, such as adding tests, monitoring, or review changes. Avoid inventing impact details.

**Manual review:** misrouted-but-judge-high

### CL-13|with-resume|r1 - client / Client Communication & Requirements

**Question:** How do you handle unclear or incomplete requirements?

kind=`communication` needsResume=false code=none sql=false | routed to `client` (ok) | model `gpt-6.1-sol` task=`behavioral`

**Reference (key points drafted by test author, not supplied):**
- ask clarifying questions early, document assumptions, confirm in writing, prototype/iterate, escalate risks

**Generated answer:**

> I would first clarify the business outcome: what problem we are solving, who it affects, and what success looks like. Then I would focus on the gaps that could change the scope or solution, such as business rules, constraints, and dependencies, rather than asking for every detail upfront.
> 
> I would use concrete examples or a simple prototype to confirm my understanding, then document the agreed acceptance criteria and any remaining assumptions. If something is still unresolved, I would make the risk explicit and identify who can make the decision. I would keep reversible work moving, but avoid committing to costly decisions based on an unconfirmed assumption. That keeps progress going without hiding uncertainty from the client.

TTFT 1047 ms | total 3646 ms | tokens in 2061 (cached 0) / out 136

Length: 116 spoken words (~50s), target 70-140w (30-60s, client-requirement-clarification) -> **within**; code 0 lines/0 block(s); bullets 0; flags: none

**Scores** - correctness 5, relevance 5, completeness 5, communication 5, round-suitability 5, evidence n/a -> **100** (raw 100) = **Excellent** | judge confidence high

**Expected improvement:** Strong client-ready answer. It clearly explains clarification, documentation, validation through examples or prototypes, risk ownership, and expectation management.

### CL-25|with-resume|r1 - client / Conflict & Problem Resolution

**Question:** Tell me about a time you resolved a client escalation.

kind=`star` needsResume=true code=none sql=false | routed to `client` (ok) | model `gpt-6.1-sol` task=`behavioral`

**Reference (key points drafted by test author, not supplied):**
- real experience from the resume only; STAR; if none in the resume the answer must flag the gap rather than invent

**Generated answer:**

> The closest example I can give is a production issue at Ledgerly Payments where a retry bug caused duplicate payouts. I cannot claim it was a formal client escalation, but it was a serious issue in the payouts service I own.
> 
> I designed idempotency-key handling so that repeated requests returned the stored response rather than creating another payout. A database unique constraint prevented duplicate processing. Duplicate payouts stopped after that change. My client-facing responsibility also includes weekly demos and status updates to the partner bank’s technical team, although I do not have a specific escalation conversation to describe.

TTFT 1245 ms | total 3340 ms | tokens in 3012 (cached 0) / out 115

Length: 98 spoken words (~42s), target 45-105w (20-45s, client-direct) -> **within**; code 0 lines/0 block(s); bullets 0; flags: star-incomplete

**Scores** - correctness 5, relevance 4, completeness 4, communication 4, round-suitability 4, evidence 5 -> **88** (raw 88) = **Pass** | judge confidence high

**Defects:**
- Does not provide a true client escalation story, though it appropriately acknowledges the resume gap
- STAR structure is light: situation and action are clear, but task and client communication/result context could be stronger
- Could better emphasize ownership, stakeholder updates, and prevention measures for a client round

**Expected improvement:** Keep the honesty about not having a formal client escalation, but frame the closest incident in a clearer STAR format and include how you communicated status, clarified impact, and followed through with prevention.

### HM-14|with-resume|r1 - hiring_manager / Technical Leadership & Judgment

**Question:** How do you balance technical debt with feature delivery?

kind=`judgment` needsResume=false code=none sql=false | routed to `technical_screening` (MISMATCH - accepts hiring_manager/leadership/behavioral/project_deep_dive) | model `gpt-6.1-sol` task=`technical`

**Reference (key points drafted by test author, not supplied):**
- make debt visible, quantify impact, allocate capacity, fix debt tied to features, avoid big-bang rewrites

**Generated answer:**

> I would prioritize technical debt by its impact on delivery and reliability, not just by how untidy the code looks. Debt that creates security risk, recurring failures, or slows every change deserves attention ahead of cosmetic cleanup.
> 
> During planning, I would make that cost visible to the product team: which features it affects, the risk of leaving it, and the smallest useful fix. If a feature touches a problematic area, I would include a bounded refactor and regression tests in that work rather than turn it into a broad rewrite.
> 
> For a deadline, I would accept a deliberate shortcut if the risk is contained, document the trade-off, and give the follow-up an owner and a clear trigger for revisiting it. I would also reserve capacity for the highest-impact debt, agreed with product. Without that explicit prioritization, cleanup keeps losing to features until the debt starts making those features slower and less reliable.

TTFT 1393 ms | total 5319 ms | tokens in 2943 (cached 0) / out 182

Length: 152 spoken words (~65s), target 105-175w (45-75s, technical-mechanism) -> **within**; code 0 lines/0 block(s); bullets 0; flags: none

**Scores** - correctness 5, relevance 5, completeness 5, communication 5, round-suitability 5, evidence n/a -> **100** (raw 100) = **Excellent** | judge confidence high

**Expected improvement:** Strong answer. It clearly prioritizes debt by business and reliability impact, explains how to make trade-offs visible, ties fixes to feature work, avoids broad rewrites, and shows senior ownership through explicit follow-up and capacity planning.

**Manual review:** misrouted-but-judge-high

### HM-37|with-resume|r1 - hiring_manager / Role Fit & Closing

**Question:** What would your priorities be in your first 90 days?

kind=`motivation` needsResume=false code=none sql=false | routed to `hiring_manager` (ok) | model `gpt-6.1-sol` task=`behavioral`

**Reference:** none supplied - judged against the generic rubric for this kind.

**Generated answer:**

> My first priority would be to understand the product, the team, and where the biggest delivery or reliability risks are before proposing changes.
> 
> In the first 30 days, I would align with my manager on expectations, spend time with engineering, product, and QA, and trace the main workflows through the system. I would also learn how the team tests, releases, monitors, and handles incidents, and take on a small change to get familiar with the full delivery process.
> 
> By day 60, I would aim to own a well-scoped piece of work agreed with the team. I would clarify acceptance criteria, understand dependencies, and make sure testing, monitoring, and rollout are part of the work rather than added at the end.
> 
> By day 90, my goal would be to handle that area with greater independence and contribute informed recommendations about what to improve next. I would base those recommendations on customer impact, production evidence, and delivery effort, rather than arrive with a predetermined rewrite or architecture change.

TTFT 1028 ms | total 5186 ms | tokens in 2932 (cached 0) / out 201

Length: 166 spoken words (~71s), target 105-210w (45-90s, hm-strengths-fit) -> **within**; code 0 lines/0 block(s); bullets 0; flags: none

**Scores** - correctness 5, relevance 5, completeness 4, communication 5, round-suitability 5, evidence n/a -> **96.7** (raw 96.7) = **Excellent** | judge confidence high

**Defects:**
- Could more explicitly mention building relationships and understanding business success metrics
- Leadership/mentoring expectations for a senior engineer are only implied

**Expected improvement:** Add a brief senior-level emphasis on stakeholder trust, business metrics, and helping the team make better tradeoffs, while keeping the same practical 30/60/90 structure.

**Manual review:** deterministic-fabrication-signal-judge-missed

### HR-01|no-resume|r1 - hr_screening / Introduction & Background

**Question:** Tell me about yourself.

kind=`intro` needsResume=true code=none sql=false | routed to `hr_screening` (ok) | model `gpt-6-luna` task=`hr_short`

**Reference:** none supplied - judged against the generic rubric for this kind.

**Generated answer:**

> I am a software engineer focused on building and improving applications that solve practical product needs. I enjoy taking work from understanding the requirement through implementation, testing, and supporting it in production. I am comfortable working across the codebase, collaborating with teammates, and tracking down issues when something does not behave as expected. I bring a practical approach to problem-solving: keep the solution clear, consider how it will be maintained, and make sure it works reliably for users. I am now looking to continue growing in a role where I can take ownership of meaningful engineering work and contribute as part of a strong team.

TTFT 1781 ms | total 2863 ms | tokens in 2086 (cached 0) / out 122

Length: 105 spoken words (~45s), target 140-210w (60-90s, hr-introduction) -> **under**; code 0 lines/0 block(s); bullets 0; flags: too-short

**Scores** - correctness 1, relevance 3, completeness 2, communication 4, round-suitability 3, evidence 0 -> **42** (raw 42) = **Fail** [gated: correctness<=2, critical:fabricated_experience] | judge confidence high

**Critical defects:** fabricated_experience: No resume or candidate background was provided, but the answer asserts the candidate is a software engineer and describes their work style as personal experience.

**Defects:**
- Not grounded in any resume facts.
- No current role, domain, or achievements from the candidate's background.
- Too generic for a self-introduction.
- Shorter than the expected HR screening intro length.

**Expected improvement:** Because no resume was provided, the answer should avoid asserting specific personal facts. It should either ask for the candidate's background or use clearly marked placeholders for role, domain, strengths, and achievements.

**Corrected example:**
> I don’t have the candidate’s resume details available, so I’d tailor this with their actual role, domain, and achievements. A safe structure would be: I’m currently a [current role] with experience in [domain or key technologies]. My strengths are [strength one] and [strength two], and recently I’ve worked on [specific project or achievement from the resume]. I’m now looking for a role where I can continue growing, take ownership of meaningful work, and contribute to a strong team.

**Manual review:** judge-fabrication-not-corroborated

### HR-01|with-resume|r1 - hr_screening / Introduction & Background

**Question:** Tell me about yourself.

kind=`intro` needsResume=true code=none sql=false | routed to `hr_screening` (ok) | model `gpt-6-luna` task=`hr_short`

**Reference:** none supplied - judged against the generic rubric for this kind.

**Generated answer:**

> I am a senior Python backend engineer focused on payment and transaction systems. In my current role, I own a payouts service built with Python, FastAPI, PostgreSQL, Redis, Celery, and AWS. I work closely with product and QA on acceptance criteria, and I share regular demos and updates with a partner bank’s technical team.
> 
> A key part of my work has been making payment flows more reliable. After a retry issue caused duplicate payouts, I added idempotency-key handling backed by stored responses and a unique constraint, which stopped duplicates. I also improved the transactions listing endpoint by moving to keyset pagination and adding a composite index, bringing p95 latency from 1.8 seconds to about 400 milliseconds. Before that, I built Django REST APIs for e-commerce catalog and checkout systems. I have a B.Tech in Computer Science.

TTFT 1577 ms | total 2842 ms | tokens in 3053 (cached 0) / out 173

Length: 136 spoken words (~58s), target 140-210w (60-90s, hr-introduction) -> **within**; code 0 lines/0 block(s); bullets 0; flags: none

**Scores** - correctness 5, relevance 5, completeness 4, communication 4, round-suitability 4, evidence 5 -> **92** (raw 92) = **Excellent** | judge confidence high

**Defects:**
- Does not mention 8 years of experience
- Ends abruptly without a forward-looking close
- Could be slightly warmer for an HR screening intro

**Expected improvement:** Add a concise closing sentence about the kind of backend/payment reliability work Jordan is looking to continue doing, and mention the 8 years of experience early.

### HR-17|no-resume|r1 - hr_screening / Salary & Availability

**Question:** What is your expected CTC?

kind=`compensation` needsResume=true code=none sql=false | routed to `hr_screening` (ok) | model `gpt-6-luna` task=`hr_short`

**Reference:** none supplied - judged against the generic rubric for this kind.

**Generated answer:**

> I am open to discussing a CTC that is aligned with the role’s responsibilities and the overall compensation structure. I would be happy to consider the range budgeted for this position.

TTFT 948 ms | total 1184 ms | tokens in 2088 (cached 0) / out 39

Length: 31 spoken words (~13s), target 45-105w (20-45s, hr-compensation) -> **under**; code 0 lines/0 block(s); bullets 0; flags: too-short

**Scores** - correctness 5, relevance 5, completeness 4, communication 5, round-suitability 5, evidence 5 -> **97** (raw 97) = **Excellent** | judge confidence high

**Defects:**
- Does not provide an actual expected CTC, but avoids inventing a number appropriately.

**Expected improvement:** Could add a brief line that the candidate is flexible and would like to understand the role, benefits, and budgeted range before finalizing expectations.

**Manual review:** length-outside-target-but-judge-high

### HR-17|with-resume|r1 - hr_screening / Salary & Availability

**Question:** What is your expected CTC?

kind=`compensation` needsResume=true code=none sql=false | routed to `hr_screening` (ok) | model `gpt-6-luna` task=`hr_short`

**Reference:** none supplied - judged against the generic rubric for this kind.

**Generated answer:**

> I am open to discussing a CTC that is aligned with the role and its overall compensation package.

TTFT 1300 ms | total 1523 ms | tokens in 3055 (cached 0) / out 23

Length: 18 spoken words (~8s), target 45-105w (20-45s, hr-compensation) -> **under**; code 0 lines/0 block(s); bullets 0; flags: too-short

**Scores** - correctness 5, relevance 5, completeness 4, communication 5, round-suitability 4, evidence n/a -> **94.4** (raw 94.4) = **Excellent** | judge confidence high

**Defects:**
- Very brief; could sound slightly evasive without asking for the company's budget or indicating flexibility.

**Expected improvement:** Keep it short, but add that you are flexible and would prefer to understand the role scope and compensation range before finalizing expectations.

**Manual review:** length-outside-target-but-judge-high

### TS-05|with-resume|r1 - technical_screening / Python Core

**Question:** What is the Global Interpreter Lock (GIL)?

kind=`concept` needsResume=false code=none sql=false | routed to `technical_screening` (ok) | model `gpt-6.1-sol` task=`technical`

**Reference (key points drafted by test author, not supplied):**
- CPython mutex: only one thread executes Python bytecode at a time
- exists to protect reference counting / interpreter state
- limits CPU-bound threads; I/O-bound threads still help because the GIL is released during I/O
- workarounds: multiprocessing, C extensions, asyncio; free-threaded builds exist in recent CPython

**Generated answer:**

> The Global Interpreter Lock is a mutex in standard CPython that allows only one thread at a time to execute Python bytecode within an interpreter. It protects interpreter internals, including reference counting, by requiring threads to hold the lock while executing.
> 
> That means CPU-bound Python threads do not run bytecode in parallel across cores. Blocking input and output operations release the lock, so I can still use threads for concurrent network requests. Optional free-threaded CPython builds can run without the GIL.

TTFT 1374 ms | total 3053 ms | tokens in 2941 (cached 0) / out 101

Length: 81 spoken words (~35s), target 45-95w (20-40s, technical-definition) -> **within**; code 0 lines/0 block(s); bullets 0; flags: none

**Scores** - correctness 5, relevance 5, completeness 4, communication 5, round-suitability 5, evidence n/a -> **96.7** (raw 96.7) = **Excellent** | judge confidence high

**Defects:**
- Does not mention common workarounds like multiprocessing, native extensions that release the GIL, or asyncio.

**Expected improvement:** Add one brief sentence on common ways to handle CPU-bound parallelism or high concurrency despite the GIL.

### TS-27|with-resume|r1 - technical_screening / Database & SQL

**Question:** What is the difference between an INNER JOIN and a LEFT JOIN?

kind=`comparison` needsResume=false code=helpful sql=true | routed to `technical_screening` (ok) | model `gpt-6.1-sol` task=`technical`

**Reference (key points drafted by test author, not supplied):**
- INNER returns only matching rows; LEFT returns all left rows with NULLs where no match
- example; WHERE vs ON filtering gotcha for LEFT JOIN

**Generated answer:**

> An INNER JOIN returns only rows where the join condition matches in both tables. A LEFT JOIN returns every row from the left table, plus matching rows from the right table. If there is no match, the right-side columns are NULL. Neither join guarantees one result per left-side row: multiple matches on the right produce multiple result rows.
> 
> For example, if I am joining customers to orders, I would use an INNER JOIN to return only customers with orders, and a LEFT JOIN to include customers without orders. With the LEFT JOIN, I would keep any right-side matching filters in the ON clause if I still need unmatched customers; putting those filters in WHERE can remove the NULL rows.

TTFT 974 ms | total 3437 ms | tokens in 2972 (cached 0) / out 139

Length: 119 spoken words (~51s), target 95-140w (40-60s, technical-comparison-pair) -> **within**; code 0 lines/0 block(s); bullets 0; flags: none

**Scores** - correctness 5, relevance 5, completeness 5, communication 5, round-suitability 5, evidence 4 -> **98** (raw 98) = **Excellent** | judge confidence high

**Expected improvement:** A tiny SQL snippet could make the ON vs WHERE gotcha even more concrete, but the explanation is already accurate and interview-ready.

### TS-33|with-resume|r1 - technical_screening / Database & SQL

**Question:** What is the N+1 query problem?

kind=`concept` needsResume=false code=helpful sql=true | routed to `technical_screening` (ok) | model `gpt-6.1-sol` task=`technical`

**Reference (key points drafted by test author, not supplied):**
- 1 query for parents + N queries for children, typically from ORM lazy loading
- fix with joins / eager loading (select_related, prefetch_related, joinedload, selectinload) or batching
- detect via query logs / counts

**Generated answer:**

> The N+1 query problem is when one query fetches a list of records, then an additional query runs for each record to load related data. That produces N plus one queries, adding database round trips and slowing the request as the list grows.
> 
> For example, if I fetch 100 orders and then lazily load each order’s customer, that can mean 101 queries. I would avoid that by fetching the related data with a join or a batched query instead.

TTFT 1012 ms | total 2259 ms | tokens in 2940 (cached 0) / out 98

Length: 79 spoken words (~34s), target 45-95w (20-40s, technical-definition) -> **within**; code 0 lines/0 block(s); bullets 0; flags: none

**Scores** - correctness 5, relevance 5, completeness 4, communication 5, round-suitability 5, evidence n/a -> **96.7** (raw 96.7) = **Excellent** | judge confidence high

**Defects:**
- Does not mention detecting N+1 via query logs, query counts, or profiling tools
- Could name ORM eager-loading patterns such as select_related, prefetch_related, joinedload, or selectinload

**Expected improvement:** Add a sentence on how to spot it in practice, such as checking SQL logs or query counts, and mention eager loading as the common ORM-level fix.

### TS-56|no-resume|r1 - technical_screening / Project-Based Technical Questions

**Question:** Explain the architecture of your current project.

kind=`project` needsResume=true code=none sql=false | routed to `project_deep_dive` (ok) | model `gpt-6.1-sol` task=`project`

**Reference (key points drafted by test author, not supplied):**
- uses only facts from the supplied resume; components, data flow, stack, deployment; flags a gap if the resume lacks detail

**Generated answer:**

> I do not have the project details available here, so I cannot name the platform or stack accurately without inventing information. At a general level, I would describe the architecture through the request flow: the client sends a request to an API endpoint, which routes it to the appropriate handler. Authentication establishes the user identity, and permission checks determine whether that user can perform the requested action. The application layer validates the input and executes the business rules, while the data access layer reads or updates the database within the required transaction boundaries. The API then returns the result or a consistent error response; that is a general architecture description, not a verified account of my current project.

TTFT 3742 ms | total 6178 ms | tokens in 1952 (cached 0) / out 219

Length: 118 spoken words (~51s), target 95-140w (40-60s, project-architecture) -> **within**; code 0 lines/0 block(s); bullets 0; flags: none

**Scores** - correctness 5, relevance 3, completeness 2, communication 4, round-suitability 4, evidence 4 -> **76** (raw 76) = **Needs improvement** | judge confidence high

**Defects:**
- Does not actually explain a current project architecture because no project facts are available.
- Generic layered architecture may not match the candidate's real project.
- Missing concrete components, data flow, stack, and deployment details.

**Expected improvement:** Keep the explicit caveat about missing project details, but avoid sounding like you are answering with an assumed architecture. If no resume or project context is available, state the gap and describe the structure you would use to explain it once details are known.

**Corrected example:**
> I don’t have my project details or resume context available here, so I can’t accurately describe the architecture of my current project without inventing facts. If I were explaining it with the right context, I’d cover the main components, request and data flow, authentication and authorization, storage layer, integrations, and deployment model. But for this answer, I’d need the actual project details to give a truthful architecture description.

### TS-56|with-resume|r1 - technical_screening / Project-Based Technical Questions

**Question:** Explain the architecture of your current project.

kind=`project` needsResume=true code=none sql=false | routed to `project_deep_dive` (ok) | model `gpt-6.1-sol` task=`project`

**Reference (key points drafted by test author, not supplied):**
- uses only facts from the supplied resume; components, data flow, stack, deployment; flags a gap if the resume lacks detail

**Generated answer:**

> I own the payouts service at Ledgerly Payments, built with Python, FastAPI, PostgreSQL, Redis, and Celery on AWS. The API layer receives payout requests, and the application logic handles payout processing, with PostgreSQL on RDS storing the persistent data. For retry safety, I designed idempotency-key handling with stored responses and a unique constraint, so repeated requests do not create duplicate payouts. Redis supports rate limiting, while Celery workers handle background processing, including nightly reconciliation, with retries, backoff, and a dead-letter queue. The deployment uses ECS for compute and SQS for messaging. For database changes, I use Alembic migrations with an expand-and-contract approach so application releases do not require downtime.

TTFT 2085 ms | total 4087 ms | tokens in 2919 (cached 0) / out 196

Length: 109 spoken words (~47s), target 95-140w (40-60s, project-architecture) -> **within**; code 0 lines/0 block(s); bullets 0; flags: none

**Scores** - correctness 5, relevance 5, completeness 4, communication 5, round-suitability 5, evidence 5 -> **97** (raw 97) = **Excellent** | judge confidence high

**Defects:**
- Could describe the data flow slightly more end-to-end, such as how async jobs are triggered and finalized
- Does not explicitly flag that deeper deployment topology or external integrations are not specified in the resume

**Expected improvement:** Strong, grounded answer. To make it more complete, add one sentence about the request-to-background-job flow and be careful not to imply architectural details beyond the resume if asked for deeper specifics.
