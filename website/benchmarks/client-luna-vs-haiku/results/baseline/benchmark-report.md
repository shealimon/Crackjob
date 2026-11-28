# Client round — Luna 6 vs Haiku

Run folder: `E:\Taufique\Product\Crack\website\benchmarks\client-luna-vs-haiku\results\baseline`
Luna model id: `gpt-6-luna`. Haiku model id: `claude-haiku-5-5`. Judge: `gpt-6.2-sol`.
Both models use the same 10 questions, the same profile, and runSolveWithForcedModel.
Core candidate: Jordan Lee, senior software engineer, 8 years. He joins partner-bank demos with the product manager and does not own the account.

## Datasets inspected

- benchmarks/hr-luna-vs-haiku — 20 recruiter questions, scored.
- benchmarks/luna-vs-haiku — 100 behavioral questions, scored. Communication items 81–90 include non-technical explanation, bad news, stakeholder expectations, unhappy client, ambiguous requirements, and project delay.
- benchmarks/project-deep-dive-luna-vs-haiku — 20 product questions, scored. Includes requirements gathering, user problems, feature value, feature order, and customer requests versus the roadmap.
- benchmarks/leadership-luna-vs-haiku — 20 leadership questions, scored. Includes late extra scope, stakeholder escalation, and commitment priority.
- benchmarks/sql-luna-vs-haiku — SQL questions, scored. No client-conversation overlap.
- src/lib/client-faq-routing.verify.ts and src/lib/unseen-questions.verify.ts — routing fixtures, not scored model answers.

## Questions skipped

- How do you handle unclear or incomplete requirements?
  - Previous: Behavioral: 'Tell me about a time you clarified ambiguous requirements.' Same competency: making a vague ask specific.
  - Replacement: CL-06 — agreeing acceptance criteria with the client before work starts.
- What would you do if the client frequently changed requirements?
  - Previous: Behavioral: 'Describe a situation where requirements changed unexpectedly.'
  - Replacement: CL-05 — additional work that was never in the agreed scope.
- How do you explain a complex technical issue to a non-technical client?
  - Previous: Behavioral: 'Tell me about a time you explained a complex technical concept to a non-technical person.' Also excluded by the client-round rule against converting a technical explanation into a client question.
  - Replacement: CL-02 — what you tell the client when the expectation itself cannot be met.
- How would you handle an unhappy client?
  - Previous: Behavioral: 'Tell me about a time you handled an unhappy client.'
  - Replacement: CL-10 — the follow-up after a concern so the client can see it was handled.
- How do you communicate project delays to a client?
  - Previous: Behavioral: 'Tell me about a time you had to communicate a project delay.'
  - Replacement: CL-08 — refusing to promise a date before the work is understood.
- What would you do if a committed delivery date were at risk?
  - Previous: Same delay-communication competency as the behavioral project-delay story. Leadership also dropped 'communicate delivery risks when stakeholders expect an earlier release' for that overlap.
  - Replacement: CL-03 — the client wants two days and the estimate is one week.
- How do you handle tight deadlines?
  - Previous: HR-17 'How do you handle pressure and tight deadlines?' and the behavioral pressure set ('competing deadlines', 'solved a problem under tight deadlines').
  - Replacement: CL-04 — routine progress updates, which none of those sets ask.
- Tell me about a time you resolved a client escalation.
  - Previous: STAR wording routes to behavioral, and the incident overlaps the unhappy-client story. Leadership LD-08 is when an internal delivery risk goes to a stakeholder, which is a different ask.
  - Replacement: CL-07 — escalating a client concern you cannot close, and what you tell the client.
- The client reports a critical production bug just before a release. What would you do?
  - Previous: Behavioral production-issue stories and 'Tell me about a time you had to prioritize a critical production issue.' The primary lens is the incident, not the client conversation.
  - Replacement: CL-01 — a client who disagrees with the proposed solution.
- How do you prioritize multiple client requests?
  - Previous: Project PD-13 (which features to build first) and leadership LD-17 (which commitment gets people first). Routing fixture only; not a scored client answer.
  - Replacement: CL-09 — ending a client meeting on one shared next step.
- How do you handle a stakeholder who asks for extra scope close to a release?
  - Previous: Leadership LD-13. That ask is which team commitment moves. The retained client ask is the conversation when the work was never in the agreement.
  - Replacement: CL-05.

## Averages

| Metric | Luna 6 | Haiku |
|---|---:|---:|
| Questions scored | 10 | 10 |
| Average score | 86.4 | 81.4 |
| Wins | 8 | 2 |
| Fabrication flags | 0 | 0 |
| Average words | 116 | 168 |
| Average latency (ms) | 2091 | 2163 |
| Average total tokens | 3287 | 5528 |
| Input tokens (sum) | 31540 | 52692 |
| Output tokens (sum) | 1326 | 2587 |
| Estimated cost (USD) | n/a | n/a |

Pricing note: `LUNA_INPUT_USD_PER_1M`, `LUNA_OUTPUT_USD_PER_1M`, `HAIKU_INPUT_USD_PER_1M`, and `HAIKU_OUTPUT_USD_PER_1M` are not set, so cost is unavailable rather than guessed.

## Criterion averages (weighted points)

| Criterion | Weight | Luna 6 | Haiku |
|---|---:|---:|---:|
| Relevance to the client-related question | 20 | 17.8 | 17.6 |
| Client communication and clarity | 15 | 12.8 | 12.3 |
| Requirement understanding and clarification | 15 | 11.5 | 11.3 |
| Client expectation management | 15 | 13.9 | 12.7 |
| Practical judgment and problem-solving | 15 | 12.4 | 12.2 |
| Experience-based personalization | 10 | 9.4 | 8.0 |
| Professional and natural communication | 5 | 4.0 | 3.9 |
| Completeness and conciseness | 5 | 4.6 | 3.4 |

## Category averages

| Category | Luna 6 | Haiku |
|---|---:|---:|
| Disagreement with a client recommendation | 88.0 | 87.0 |
| Infeasible client expectations | 86.5 | 78.8 |
| Client date versus the estimate | 93.3 | 80.8 |
| Progress updates to a client | 83.3 | 83.5 |
| Work outside the agreed scope | 91.5 | 82.5 |
| Acceptance criteria with a client | 82.3 | 80.5 |
| Escalating a client concern | 82.8 | 83.8 |
| Refusing an early date promise | 87.0 | 86.3 |
| Leaving a client meeting aligned | 81.5 | 76.5 |
| Following up on a client concern | 87.5 | 74.3 |

## Question comparison

### CL-01 — How do you handle a client who disagrees with your proposed solution?

Better model: Luna. Difference: 1.
Reason: A is tighter and clearer about Jordan's role. B is more concrete about what he'd ask and how he'd turn the disagreement into a documented next step, though it could do that in fewer words.

Luna 6 score: 88. Latency: 2691 ms. Words: 125. Tokens in/out: 3132 / 142.
Luna notes: Uses the bank demo accurately and makes clear that scope and timing go through the product manager. It says Jordan would understand the concern, but doesn't show what he'd ask to uncover it or how he'd confirm the next step with the client.

I first acknowledge the concern and understand what the client is trying to achieve, then I explain the trade-offs in plain terms and work toward a decision based on the release priorities.

In our weekly demos with the partner bank’s technical team, alongside the product manager, the bank requested bulk CSV upload close to the first release. The operations lead clarified that the more important need was a clear already-paid status when a request was retried. I agreed that we should keep that status in scope and leave the upload out.

If there are still different views, I would lay out the options and their delivery impact, then align with the product manager on scope and timing rather than making a commitment on my own.

Haiku score: 87. Latency: 3180 ms. Words: 255. Tokens in/out: 5234 / 415.
Haiku issues: “What it costs” is ambiguous: engineering effort is within Jordan's role, but client pricing is not.
Haiku notes: Shows how Jordan would uncover a constraint, compare options, recommend a path, and record the decision before the product manager confirms scope and timing. The bank example is supported, but the duplicate-payout result is tangential. 'Arguing about the same thing' sounds adversarial.

When a client pushes back on my proposal, I start by making sure I understand the concern fully. I ask them to walk me through what worries them, because often the disagreement is about a constraint I didn't know about.

Then I check the facts together. We look at the requirement, the data, and what the system actually does today, so we are arguing about the same thing.

After that I lay out the options in plain terms. I usually give them two or three paths, each with what it costs, what risk it carries, and how long it would take. I try to keep the language free of internal jargon, since most client stakeholders care about the business effect.

I also make a recommendation, and I say why. If it is not the option they prefer, I tell them what we give up by going their way, so the decision is an informed one.

Once we agree, I write down the decision and the next steps so everyone works from the same picture. Scope and dates go through the product manager, so I bring the agreed direction back to them to confirm the commitment before anything is promised.

One example from my work on Ledgerly Payouts: the bank wanted a bulk CSV upload close to the first release. Their operations lead said the first release needed a clear already-paid status on retries instead. We agreed to leave the upload out and keep the already-paid status, and duplicate payouts from retries stopped after one-payout-per-request shipped.

### CL-02 — What would you do if the client's expectations were technically infeasible?

Better model: Luna. Difference: 7.7.
Reason: A gives a complete, role-appropriate response within the length target. B does a better job of putting discovery first, but its unsupported attribution and unfinished close weaken the answer. Neither gives a direct line Jordan could use with the client.

Luna 6 score: 86.5. Latency: 2660 ms. Words: 98. Tokens in/out: 3130 / 113.
Luna issues: Describes the conversation rather than showing what Jordan would say to the client.
Luna notes: Offers feasible alternatives, explains their trade-offs, and routes scope and dates through the product manager. The bank example matches the profile. It would be stronger with a direct question about the client's must-have outcome before recommending an option.

I would be transparent about the technical constraint and explain why the request cannot be delivered as stated. Then I would offer feasible options, including what each means for scope, risk, and timing, and recommend the option that best protects the client’s main objective. I would align on priorities with the client and product manager, then confirm any scope or date changes through the product manager rather than committing on my own. In a weekly demo with the partner bank, I supported keeping the already-paid retry status for the first release and leaving the requested bulk upload out.

Haiku score: 78.8. Latency: 1763 ms. Words: 142. Tokens in/out: 5230 / 227.
Haiku issues: Unsupported attribution of the upload request to the operations lead.; Exceeds the spoken length target and ends mid-sentence.
Haiku notes: Starts with the client's underlying goal and makes clear that Jordan does not commit to dates alone. The response cuts off before finishing the next step. It also attributes the upload request to the operations lead, whom the profile identifies as the person who clarified the retry priority, not as the requester.

If a client's expectations are technically infeasible, I would not just say no. I would first make sure I understand the business goal behind the request, because there is often a route that gets them the outcome without the impossible part.

Then I would explain the constraint in plain words, with a concrete example of what is and is not possible in the time or budget. On Ledgerly Payouts, when the bank's operations lead asked for a bulk CSV upload close to the first release, we did not build a second upload path. We kept the one-payout-per-request rule and added a clear already-paid status, which solved the retry problem they actually cared about.

Scope and dates would go through the product manager, because I do not commit to a date on my own. We would agree on what ships first, what mo

### CL-03 — The client wants a feature delivered in two days, but your estimate is one week. What would you do?

Better model: Luna. Difference: 12.5.
Reason: A better addresses why the client needs the feature in two days and makes any reduced delivery conditional on feasibility. B is stronger on agreeing a follow-up, but it should bring the options to the client promptly with the product manager rather than defaulting to the next demo.

Luna 6 score: 93.3. Latency: 2608 ms. Words: 188. Tokens in/out: 3140 / 212.
Luna notes: Explains the one-week estimate, checks why two days matters, and offers a smaller release only if it can be delivered reliably. The CSV example is accurate and illustrates the trade-off without overstating Jordan's role. A specific time to get back to the client would make the next step clearer.

I would not agree to the two-day date before checking what can safely be delivered. I would explain that my current estimate is one week, then quickly review the requested scope, the reason for the deadline, and any dependencies with the product manager and relevant team.

If there is a smaller, valuable slice that can be delivered in two days without compromising reliability, I would offer that as an option and be clear about what would remain for the full release. If the complete feature genuinely needs a week, I would explain the risks of compressing it and recommend a realistic date rather than make a commitment I cannot support.

In my current role, the partner bank asked for a bulk CSV upload close to the first release. During a weekly demo with the product manager present, the operations lead clarified that a clear already-paid status on retries mattered more for the first release. I supported keeping that priority and leaving the upload out. Scope and dates went through the product manager, so I would use that same process here and align on the trade-off with the client.

Haiku score: 80.8. Latency: 2908 ms. Words: 199. Tokens in/out: 5241 / 299.
Haiku issues: Suggests finishing the remainder within a week after a split release without confirming that the split preserves the estimate.; Two of the three options overlap, and waiting for the next weekly demo may not fit the client's deadline.
Haiku notes: Keeps the product manager involved and ends with a useful check-in. It clarifies scope but does not ask what drives the two-day deadline. The narrow-release option should be explicitly conditional on a confirmed estimate, and the next weekly demo may be too late.

I would not agree to two days on my own. First, I would confirm with the product manager exactly what "the feature" means for the client, because the smallest version may fit in two days and the full version will not.

Then I would break the work into pieces and estimate each one. My one-week estimate has assumptions behind it, like a dependency on a shared service or testing with the bank's operations team, so I would show those openly.

Next I would offer options. One is to ship a narrow version in two days and finish the rest in the week. Another is to keep the full scope and move the date to one week. A third is to cut something the client does not need first.

I would bring that to the client in the next weekly demo, with the product manager in the room. I would explain the trade-off in plain words, and let the client choose.

Last, I would not promise a date I cannot back up. If the client still needs two days, I would say clearly what can and cannot happen in that time, and agree the next check-in so nothing slips quietly.

### CL-04 — How will you keep the client updated on progress?

Better model: Haiku. Difference: -0.2.
Reason: A is more actionable about what to share and how to handle a slip. B is tighter and clearer about separating confirmed progress from open decisions. Both respect the product manager's role, but neither explicitly checks what information or level of detail the bank wants from progress updates.

Luna 6 score: 83.3. Latency: 1918 ms. Words: 123. Tokens in/out: 3128 / 142.
Luna issues: Claims Jordan took the CSV decision back through the product manager afterward; the profile does not establish that follow-up.
Luna notes: Keeps the focus on weekly demos, reviewable progress, and what is confirmed versus still open. The CSV example shows that he heard the bank's priority. The answer would be stronger if he asked what the bank wants surfaced in updates and said how he would flag a material change before the next demo.

I keep the client updated through the weekly demos with the product manager, sharing progress, what is ready to review, and any decisions or risks that could affect scope. I make sure the update is clear about what is confirmed and what still needs alignment, rather than promising a date or change on my own. For example, when the partner bank asked for a bulk CSV upload close to the first release, I discussed the request in a demo and aligned with the operations lead on prioritizing a clear already-paid status for retries. I took that decision back through the product manager, since scope and dates go through them. That way, the client can see the trade-off and the next step without surprises.

Haiku score: 83.5. Latency: 2264 ms. Words: 189. Tokens in/out: 5225 / 308.
Haiku issues: Presents a between-demo written status routine as an established practice, which the profile does not confirm.
Haiku notes: Gives a practical weekly cadence, explains what the bank would see, and says how Jordan would handle a potential slip without making a solo commitment. The CSV example shows that he listens to the operations lead, but he does not explicitly ask what the bank wants covered in future updates. The delivery metrics are supported, but the list-speed metric adds little to this answer.

Right now, I keep the client updated through a weekly demo, and the product manager is in the room with me. That gives the partner bank's operations lead a look at what changed, what is still open, and what we are doing next, and it means the scope conversations stay with the product manager rather than with me alone.

Between demos, we share a short written status with the product manager, covering what shipped, what is in progress, and any risk that could move a date. I do not set client dates on my own, so if something is slipping, I raise it with the product manager first so we can agree on what to tell the bank.

One example from our work: the bank asked for a bulk CSV upload close to the first release. The operations lead said the first release needed a clear already-paid status on a retry instead. We agreed to leave the upload out and keep the status, and we shipped one-payout-per-request. Duplicate payouts from retries stopped after that, and the operations list dropped from about 1.8 seconds to about 400 milliseconds at p95.

### CL-05 — How do you respond when a client asks for additional work that sits outside the agreed scope?

Better model: Luna. Difference: 9.
Reason: A is stronger because it clarifies the client's need before discussing trade-offs and uses the bank example faithfully. B gives a useful process for verifying scope and documenting impact, but it misses the client's underlying need and adds unsupported details to the example.

Luna 6 score: 91.5. Latency: 2517 ms. Words: 162. Tokens in/out: 3136 / 184.
Luna notes: Acknowledges the request, asks what problem it solves, and explains the trade-off without committing on the spot. The CSV example accurately describes Jordan's role. A direct client-facing question about whether the request is needed for the first release would make the response more concrete.

I first acknowledge the request and clarify the problem it is meant to solve, then I assess the impact on the agreed priority and current delivery plan.

In the weekly demos with the partner bank’s technical team, I work alongside the product manager, who owns the scope and dates, so I would not commit to additional work on my own.

I would explain the trade-off in plain terms and bring the options to the product manager: assess the request for a later release, or replace a current priority if the client considers it more important. I would make sure we understand the implications for the first release before agreeing on a path.

For example, close to the first release, the bank asked for bulk CSV upload. The operations lead said that a clear already-paid status on retries mattered more for the first release. I agreed to keep the upload out and preserve that priority, so we could focus on preventing duplicate payouts.

Haiku score: 82.5. Latency: 2242 ms. Words: 201. Tokens in/out: 5239 / 296.
Haiku issues: Attributes the decision to leave out CSV upload to the operations lead and product manager; the profile says the operations lead clarified the priority and Jordan agreed to leave the upload out.; Claims that the decision kept the release on track, an outcome the profile does not establish.
Haiku notes: Verifying scope, documenting the trade-off, and routing decisions through the product manager are practical. But checking whether work is out of scope is not the same as asking what the client needs or why it matters now.

I would start by not agreeing on the spot, and I would check whether the request is actually outside what we committed to.

Scope and dates on our project go through the product manager, so my first step is to bring that person in rather than promise anything myself.

I would write down the new request, what it would change in the current plan, and what it would push back.

Then I would share that with the product manager and the client contact so everyone sees the same trade-off in plain terms.

If the client still wants it, the options are usually to add it as a separate change with its own estimate, swap it in for something of similar size, or schedule it for a later release.

I would not commit to a date until the product manager and the team have looked at the work.

On our payouts project, a similar pattern came up in a weekly demo: the bank asked for a bulk CSV upload close to the first release. The operations lead and the product manager agreed to leave it out and ship the already-paid status for retried requests first, and that kept the release on track.

### CL-06 — How do you agree acceptance criteria with a client before work starts?

Better model: Luna. Difference: 1.8.
Reason: A is more concise and closer to the spoken target. B is more concrete about what makes a criterion testable. Both would improve by showing the client confirmation step: ask what the operator must see on a retry, write down the expected result and the CSV exclusion, then confirm both with the client and product manager before work starts.

Luna 6 score: 82.3. Latency: 1605 ms. Words: 84. Tokens in/out: 3130 / 99.
Luna issues: The profile supports the demo agreement but does not establish that it happened before implementation.
Luna notes: Uses the bank example efficiently and respects the product manager’s role. It describes a testable outcome but doesn’t show what Jordan would ask the client or how he would record and confirm the criteria before starting.

I align acceptance criteria with the client and product manager before work starts, making sure they describe a clear user outcome and how we will verify it. In our weekly demos with the partner bank, we focused the first release on showing a clear already-paid status when a payout request was retried, rather than adding a bulk upload path. I clarified that priority with the operations lead, and the product manager handled scope and dates. That gave us an agreed, testable outcome before implementation.

Haiku score: 80.5. Latency: 1676 ms. Words: 141. Tokens in/out: 5231 / 227.
Haiku issues: Exceeds the spoken length target and repeats the already-paid example.; Presents the operations lead’s attendance and the product manager’s post-demo follow-up as routine, which the profile does not establish.
Haiku notes: Explains observable criteria and gives a concrete retry example. It says the criteria are written down but doesn’t say how Jordan checks the wording with the client and confirms agreement before work starts.

At Ledgerly Payments, we agree acceptance criteria in the weekly demo with the product manager and the partner bank's operations lead in the room.

We start from what the operations staff need to do: release a payout batch and trust that a retry does not pay the same person twice.

We write each criterion as something they can see and test, not a technical design. For example, one criterion is that a retried request shows an already-paid status.

When the bank asked for a bulk CSV upload close to the first release, the operations lead said the first release needed the already-paid status, not another upload path. I agreed to leave the upload out of that release.

I do not set the final scope or dates alone. The product manager carries scope and dates back to the client after the demo.

### CL-07 — When a client concern is bigger than what you can resolve yourself, how do you escalate it and what do you tell the client?

Better model: Haiku. Difference: -1.
Reason: A is tighter and more explicit about clarifying impact before escalation. B gives a more actionable handoff and follow-up plan, but it should check what the client needs before defaulting to the next demo. Neither answer invents account ownership or promises a delivery date.

Luna 6 score: 82.8. Latency: 1577 ms. Words: 96. Tokens in/out: 3143 / 111.
Luna issues: Mostly describes what Jordan would say rather than saying it directly to the client.; Does not specify what Jordan would ask to clarify urgency or the outcome the client needs.
Luna notes: Clarifies the concern and its impact before escalating to the product manager. Distinguishes a follow-up from a commitment. The CSV example is grounded in the profile, but it illustrates prioritization more clearly than escalation and takes up space that could go to client-facing wording.

I would first clarify the concern and assess its impact, then bring the relevant issue to the product manager, who coordinates scope and dates with the client. I would tell the client what I know, what needs a decision, and when I can confirm the next step, without making a commitment on my own. In our weekly demos with the partner bank, when they requested bulk CSV upload close to release, I aligned with the product manager and explained that the first release would keep the already-paid status because it addressed the bank’s immediate retry concern.

Haiku score: 83.8. Latency: 1996 ms. Words: 121. Tokens in/out: 5247 / 178.
Haiku issues: Does not explicitly ask the client about impact, urgency, or the outcome they need.; Defaults to the weekly demo without saying how an urgent concern would be handled sooner.; Exceeds the spoken word target and only partly uses client-direct wording.
Haiku notes: Gives a practical handoff: document what the client sees, separate confirmed facts from open questions, involve the product manager, and tell the client when to expect an update without promising a fix or delivery date.

When a client concern is bigger than what I can resolve myself, I escalate it to the product manager first, because scope and dates go through them and I do not set a client date alone.

I write up the concern with the facts: what the client sees, what we have confirmed, and what we still need to check.

In the weekly demo, the product manager and I walk the client's operations lead through the options and the trade-offs, so the decision is made with them in the room.

What I tell the client is simple: we heard the concern, here is what we know, here is what we are checking, and here is when they will hear from us next.

### CL-08 — A client asks you to promise a date before the work is understood. What do you say?

Better model: Luna. Difference: 0.7.
Reason: A is more concrete about discovery and follow-up. B draws a clearer line between an estimate and a commitment and gives the client a practical option if the deadline cannot move. Neither invents client history or account ownership.

Luna 6 score: 87. Latency: 1898 ms. Words: 101. Tokens in/out: 3330 / 115.
Luna notes: Acknowledges the client's planning need, keeps the product manager involved, and offers scope trade-offs if the deadline is fixed. It would be stronger with a direct question about what must be ready and an agreed time for the next update.

I would be transparent that I cannot responsibly commit to a date before we understand the scope and dependencies. I would acknowledge the client’s need to plan, then explain that I will work with the product manager to clarify the requirement, assess the work and risks, and come back with a realistic estimate and any assumptions. Since dates and scope go through the product manager, I would not promise one on my own. If the deadline is fixed, I would help identify what can safely be prioritized or deferred, so the client has a practical option rather than an unsupported commitment.

Haiku score: 86.3. Latency: 1742 ms. Words: 131. Tokens in/out: 5578 / 183.
Haiku issues: Promises a date as the output of discovery before knowing whether one can be supported.
Haiku notes: Asks what outcome the client needs and what must be ready by then. A short discovery session and a dated follow-up make the next step concrete. The opening promises to return with a date, though the discovery may only support an estimate or an update.

I would not promise a date before I understand the work. I would tell the client that I want to size it properly first, and that I will come back with a date within a set window.

Here is how I would handle it. I would ask the product manager to join the conversation, since scope and dates go through them on this project. I would ask the client what outcome they need and what has to be true by then. I would list the main unknowns and the dependencies I can see so far.

Then I would give a clear next step, like a short discovery session and a written estimate by a specific day. A date given too early usually causes more damage than a slightly later, well-supported one.

### CL-09 — How do you run a client meeting so both sides leave with the same next step?

Better model: Luna. Difference: 5.
Reason: A gives the more practical meeting close, but runs long and invents details about what happened afterward. B is concise and faithful to the profile, but leaves the key confirmation step too abstract.

Luna 6 score: 81.5. Latency: 1704 ms. Words: 89. Tokens in/out: 3134 / 103.
Luna notes: The bank example shows how clarifying the operations lead's priority changed the scope decision, and it stays within Jordan's role. It says he confirms the next step, but does not show the actual readback, name an owner, or ask the client to confirm they heard the same thing.

I keep the meeting focused on the client’s priority and the decision needed, then confirm the agreed next step before we close. In our weekly demos with the partner bank’s technical team, I work with the product manager to clarify requests against the release priorities. When the bank asked for bulk CSV upload close to the first release, the operations lead clarified that a clear already-paid status on retries mattered more. I confirmed that understanding and aligned on leaving upload out; scope and dates went through the product manager.

Haiku score: 76.5. Latency: 1990 ms. Words: 155. Tokens in/out: 5232 / 227.
Haiku issues: Unsupported claims that the agreement was written down in the meeting and that the product manager confirmed a date with the bank.; Exceeds the 105-word spoken target.
Haiku notes: The readback is the strongest part: it names who does what, by when, and what both sides will see at the next demo. It also keeps scope and dates with the product manager. But presenting options is not the same as asking what operations needs, and the example adds unsupported follow-through.

I run the client meeting around the decision we need to leave with, so I start by stating that decision and the date we need it by.

Then I walk through the two or three options on the table, with what each one means for their operations team and what it costs us in scope or timing.

Before anyone closes, I read back the next step in plain words: who does what, by when, and what we will show at the next demo.

On our payouts work, the bank's operations lead and I agreed in a demo to keep the already-paid status and drop the bulk CSV upload from the first release. We wrote that down in the meeting, and the product manager confirmed the date with them.

Scope and dates go through the product manager, so I make sure that person is in the room or confirms by email before we call it agreed

### CL-10 — After a client raises a concern, how do you follow up so they can see it was handled?

Better model: Luna. Difference: 13.2.
Reason: B gives a concise, profile-grounded way to make the outcome visible without promising a delivery date. A is stronger on the initial acknowledgment and clarification, but its unsupported and unfinished example weakens the part that matters most here: showing the client what happened.

Luna 6 score: 87.5. Latency: 1732 ms. Words: 93. Tokens in/out: 3137 / 105.
Luna notes: Uses the supported bank example to show how the client's priority was reflected in scope and offers a practical follow-up in the next demo. It would be stronger if it said what Jordan would show and asked the client to confirm that it addressed the concern.

I follow up by confirming the concern and the agreed action, then make the status visible in the next weekly demo with the product manager. For example, when the partner bank raised a bulk CSV upload request close to the first release, the operations lead clarified that an already-paid status on retries mattered more. I agreed to keep the upload out and preserve that status, so the client could see the decision reflected in the release scope. I leave dates and scope decisions with the product manager rather than committing on my own.

Haiku score: 74.3. Latency: 1872 ms. Words: 148. Tokens in/out: 5235 / 227.
Haiku issues: Claims the retry behavior was confirmed in the next demo, which the profile does not support.; Exceeds the spoken length target and ends mid-sentence.
Haiku notes: The written acknowledgment, check for understanding, and clear update cadence are useful. It correctly routes scope and dates through the product manager, but it never finishes explaining how the client would verify the outcome.

I would start by replying to the client the same day, in writing, so they know it is in hand. I would confirm what I understood their concern to be, so they can correct me before anyone spends time on the wrong problem.

Then I would check the facts with our team, and I would tell the client what I am checking and when they will hear back.

Once we know the cause, I would send a short update with what we found, what we are doing about it, and a realistic next step. If the fix needs a decision on scope or dates, I would bring the product manager in, because they own those calls, not me.

On Ledgerly Payouts, our weekly demos with the bank worked this way. When the operations lead raised a retry concern, we confirmed the behavior in the next demo and agreed
