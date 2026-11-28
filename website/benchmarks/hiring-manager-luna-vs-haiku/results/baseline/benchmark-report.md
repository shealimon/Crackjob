# Hiring manager round — Luna 6 vs Haiku

These 10 questions were executed through the production hiring-manager flow. The experience-adaptation run is supplementary and is not part of this average.

Run folder: `E:\Taufique\Product\Crack\website\benchmarks\hiring-manager-luna-vs-haiku\results\baseline`
Luna model id: `gpt-6-luna`. Haiku model id: `claude-haiku-5-5`. Judge: `gpt-6.2-sol`.
Both models use the same 10 questions, the same profile, and runSolveWithForcedModel.
Core candidate: Jordan Lee, senior software engineer, 8 years. He recommends a product trade-off on Ledgerly Payouts and does not own the roadmap, the date, or a team.
Production routing was not changed. Service hiring manager stays Haiku primary with Luna backup. Product hiring manager stays Terra primary with Sol backup.

## Datasets inspected

- benchmarks/hr-luna-vs-haiku — 20 recruiter questions, scored. Includes why we should hire you, strengths, and a biggest achievement.
- benchmarks/luna-vs-haiku — 100 behavioral questions, scored. Includes ownership, incomplete information, ambiguous requirements, stakeholder expectations, and impact.
- benchmarks/project-deep-dive-luna-vs-haiku — 20 product questions, scored. Users, objectives, feature order, roadmap, feedback, and what to change in that product.
- benchmarks/leadership-luna-vs-haiku — 20 leadership questions, scored. Team accountability, capacity versus priority, and late extra scope.
- benchmarks/client-luna-vs-haiku — 10 client questions, scored. Client dates, scope, and follow-up.
- benchmarks/sql-luna-vs-haiku — SQL questions, scored. No product-judgment overlap.

## Final 10 questions

- HM-01 (Product, users, and business objective): How do you work out what a product is for, who it serves, and which business objective your work is supposed to move, before you start?
- HM-02 (Contribution linked to product and business impact): How do you connect work you personally finish to a product outcome and a business reason, without claiming a result you cannot show?
- HM-03 (Ownership of a product result): When a product result is yours to carry, how do you decide what you will personally own until that result is visible to users?
- HM-04 (Decision when priorities are unranked): When a product goal is agreed but nobody has ranked the user needs inside it, how do you decide what you will do first?
- HM-05 (Competing product requirements): How do you choose between a requirement that protects a workflow users already depend on and a requirement that opens a new business opportunity, when you can finish only one?
- HM-06 (Product trade-off): How do you handle a product trade-off when the simpler experience for users would miss a business goal you were asked to hit?
- HM-07 (Aligning product, business, and delivery interests): How do you align product, business, and delivery interests when each one wants a different outcome from the same release and you do not run the team?
- HM-08 (Customer feedback into the next piece of work): How do you change what you will build next when customer feedback reaches you through someone else, and you did not hear it yourself?
- HM-09 (Product goal, delivery expectation, and people): When the product goal, the delivery expectation, and the people available cannot all be met, which one do you protect and how do you decide?
- HM-10 (Accountability and the next choice): After a product result misses what users needed, how do you account for your part and what do you change in how you choose the next piece of work?

## Questions skipped

- Who are the primary users of this product, and what are their main needs?
  - Reason: Project PD-02. That ask is a walkthrough of the users of the product already shipped.
  - Replacement: HM-01 — how you find the user and the business objective before you start work.
- What was the main objective behind building this product?
  - Reason: Project PD-03. Same past-product narration.
  - Replacement: HM-01.
- What customer job was this product built to take over, and what was painful about doing that job before the product existed?
  - Reason: Project PD-01.
  - Replacement: HM-01.
- Which product outcome depended on the area you owned, and what would have been worse for users if that area had not shipped?
  - Reason: Project PD-08. That ask is the past outcome of an owned area.
  - Replacement: HM-02 — how you connect finished work to a product outcome without inventing a result.
- Describe the business impact of your engineering work.
  - Reason: Length fixture only, but the competency is the same impact claim as PD-08 and the behavioral achievement set. Not used as a scored hiring-manager question.
  - Replacement: HM-02.
- How did you decide which product features should be developed first?
  - Reason: Project PD-13. Past feature order for this product.
  - Replacement: HM-04 — an agreed goal whose user needs are still unranked.
- How did you balance customer requests against the product roadmap?
  - Reason: Project PD-14.
  - Replacement: HM-05 — protect an existing workflow or open a new business opportunity, when only one can finish.
- How did you decide what should be included in the initial product release versus a later release?
  - Reason: Project PD-16.
  - Replacement: HM-05.
- Tell me about a time you took ownership of a critical issue.
  - Reason: Behavioral item 21. A past incident, not how you carry a product result.
  - Replacement: HM-03 — what you personally own until users can see the result.
- How do you keep a cross-functional team accountable for the delivery commitments it made?
  - Reason: Leadership LD-01. Team accountability, not the candidate's own product result.
  - Replacement: HM-03.
- When a delivery commitment slips, how do you split what you personally own from what stays with the person doing the work?
  - Reason: Leadership LD-07.
  - Replacement: HM-03.
- Describe a situation where you had to make a decision with incomplete information.
  - Reason: Behavioral item 42. A past STAR decision, not an unranked product goal.
  - Replacement: HM-04.
- Tell me about a time you clarified ambiguous requirements.
  - Reason: Behavioral item 89. Also skipped by the client benchmark for the same competency.
  - Replacement: HM-04.
- How do you decide what to move when product priorities conflict with the team's available capacity?
  - Reason: Leadership LD-06. The team-capacity call.
  - Replacement: HM-09 — which of the product goal, the delivery expectation, and the people available you protect.
- Tell me about a time you managed conflicting stakeholder expectations.
  - Reason: Behavioral item 83. A past stakeholder story.
  - Replacement: HM-07 — aligning product, business, and delivery interests when you do not run the team.
- How do you handle a stakeholder who asks for extra scope close to a release the team has already committed to?
  - Reason: Leadership LD-13.
  - Replacement: HM-07.
- How did you understand the actual problems users were facing?
  - Reason: Project PD-10.
  - Replacement: HM-08 — feedback that reached you through someone else, and what you change next.
- After a client raises a concern, how do you follow up so they can see it was handled?
  - Reason: Client CL-10. The client conversation, not the next product choice.
  - Replacement: HM-08.
- The client wants a feature delivered in two days, but your estimate is one week. What would you do?
  - Reason: Client CL-03.
  - Replacement: HM-09.
- If you were given another opportunity to improve this product, what would you change and why?
  - Reason: Project PD-20. A change to the past product.
  - Replacement: HM-10 — your part in a miss, and what you change in how you choose the next piece of work.
- Which assumption about users turned out to be wrong once the product was in their hands, and how did that change the product?
  - Reason: Project PD-19.
  - Replacement: HM-10.
- Why should we hire you?
  - Reason: HR-10, scored in the recruiter benchmark. It is a fit pitch, not a product judgment.
  - Replacement: HM-02.
- Tell me about a difficult technical decision you made.
  - Reason: Excluded by the hiring-manager scope. A technical decision is not a product-judgment question.
  - Replacement: HM-06 — a product trade-off between a simpler user experience and a business goal.
- How have you mentored junior engineers?
  - Reason: Behavioral item 25 and the leadership mentoring shape. Not a product question.
  - Replacement: HM-03.

## Averages

| Metric | Luna 6 | Haiku |
|---|---:|---:|
| Questions scored | 10 | 10 |
| Average score | 89.0 | 85.9 |
| Wins | 7 | 3 |
| Fabrication flags | 0 | 0 |
| Average words | 162 | 244 |
| Average latency (ms) | 2452 | 2757 |
| Average total tokens | 3679 | 6063 |
| Input tokens (sum) | 34880 | 56680 |
| Output tokens (sum) | 1911 | 3951 |
| Estimated cost (USD) | n/a | n/a |

Pricing note: `LUNA_INPUT_USD_PER_1M`, `LUNA_OUTPUT_USD_PER_1M`, `HAIKU_INPUT_USD_PER_1M`, and `HAIKU_OUTPUT_USD_PER_1M` are not set, so cost is unavailable rather than guessed.

## Criterion averages (weighted points)

| Criterion | Weight | Luna 6 | Haiku |
|---|---:|---:|---:|
| Relevance to the Hiring Manager question | 15 | 13.7 | 12.8 |
| Product and business understanding | 20 | 17.4 | 18.2 |
| Ownership and accountability | 15 | 13.2 | 12.3 |
| Decision-making and prioritization | 15 | 13.1 | 13.2 |
| Customer and stakeholder understanding | 15 | 13.3 | 12.9 |
| Experience-based personalization | 10 | 9.4 | 8.8 |
| Natural and professional communication | 5 | 4.3 | 4.0 |
| Completeness and conciseness | 5 | 4.7 | 3.8 |

## Category averages

| Category | Luna 6 | Haiku |
|---|---:|---:|
| Product, users, and business objective | 92.3 | 82.8 |
| Contribution linked to product and business impact | 97.0 | 97.5 |
| Ownership of a product result | 84.3 | 92.5 |
| Decision when priorities are unranked | 91.8 | 85.3 |
| Competing product requirements | 88.8 | 88.5 |
| Product trade-off | 84.8 | 79.5 |
| Aligning product, business, and delivery interests | 90.3 | 80.3 |
| Customer feedback into the next piece of work | 84.8 | 73.5 |
| Product goal, delivery expectation, and people | 92.8 | 87.0 |
| Accountability and the next choice | 83.0 | 92.0 |

## Tests that failed or could not be completed

All 10 core questions were generated for both models and scored. No core test failed.

## Question comparison

### HM-01 — How do you work out what a product is for, who it serves, and which business objective your work is supposed to move, before you start?

Better model: Luna. Difference: 9.5.
Reason: A gives a fuller account of who the product serves and cites a supported outcome. B more directly answers how Jordan works out what matters before starting: he checks his understanding with the product manager and people close to the workflow, then uses that input to recommend a trade-off within his remit.

Luna 6 score: 92.3. Latency: 2390 ms. Words: 173. Tokens in/out: 3490 / 199.
Luna criteria: relevance=9.5, product=9, ownership=9.5, decision=9, stakeholders=9, experience=9.5, natural=9, conciseness=9.5.
Luna issues: Omits the secondary users: finance contacts at the businesses being paid.
Luna notes: Explains how Jordan would check his understanding before starting, then shows how the operations lead's input informed a real priority recommendation. Clearly separates the workflow and list Jordan owned from the roadmap and release date.

I start by clarifying who uses the product, what they need to accomplish, and which business objective the work is meant to support. Then I check that understanding with the product manager and the people closest to the workflow, so I am not treating an assumption as a priority.

On Ledgerly Payouts, the primary users are bank operations staff releasing and checking payout batches. Their core need is to release a batch and trust that a retry will not pay someone twice. The business objective is to stop duplicate payouts and make the operations list usable during a batch review.

That framing helped me recommend a clear already-paid status for retries rather than adding a bulk CSV upload to the first release. The operations lead raised the need in a demo, and the product manager confirmed the release priority. I owned the payout request workflow and operations list; the product manager owned the roadmap and release date. Before I start, I make sure the user need, intended outcome, and decision owner are clear.

Haiku score: 82.8. Latency: 3116 ms. Words: 224. Tokens in/out: 5666 / 366.
Haiku criteria: relevance=8, product=9, ownership=7.5, decision=8.5, stakeholders=8, experience=9, natural=8, conciseness=7.5.
Haiku issues: Leaves out the operations lead's input, the clearest evidence of how Jordan learned what mattered for the first release.; The closing revenue and adoption disclaimer is unnecessary.; The explanation slightly blurs the role of the already-paid status with the one-payout-per-request behavior that stopped duplicate payouts.
Haiku notes: Identifies both user groups and the supported business objectives, then gives a practical test for whether a change serves either objective. The CSV trade-off is grounded in the profile, but the answer says less about how Jordan validates his understanding before starting. It distinguishes recommendation from product authority without naming the workflow and list he personally owned.

Before I start on anything, I want to know who the product serves and what job it does for them. For Ledgerly Payouts, the primary users are bank operations staff who release payout batches. The finance contacts at the paid businesses are secondary.

Then I look at the business objective the work is supposed to move. On our payouts product, that was stopping duplicate payouts and making the operations list usable during a batch review.

I check the work against that. I ask whether the change touches the request that could pay someone twice, or the list the operations team uses to check a batch.

When a request comes in, I do not decide the priority alone. The product manager owns the roadmap and the release date. My part is to recommend which user outcome to protect and say why.

A good example is when the bank asked for a bulk CSV upload close to the first release. I recommended leaving it out and keeping a clear already-paid status on retries, because that protected the users from paying twice. The product manager agreed and kept the status in the first release.

The result I can point to is that duplicate payouts from retries stopped after one-payout-per-request shipped. I cannot claim a revenue or adoption number, because those are not something I can point to.

### HM-02 — How do you connect work you personally finish to a product outcome and a business reason, without claiming a result you cannot show?

Better model: Haiku. Difference: -0.5.
Reason: Both answers stay within the evidence and avoid claiming unmeasured business impact. A makes the trade-off more explicit; B answers more efficiently and states the ownership boundary more clearly.

Luna 6 score: 97. Latency: 3021 ms. Words: 181. Tokens in/out: 3485 / 214.
Luna criteria: relevance=10, product=9.5, ownership=10, decision=9, stakeholders=10, experience=10, natural=9, conciseness=10.
Luna notes: Directly links owned work to user needs, business objectives, and observed results while making the product manager's scope and timing authority explicit. Explains why the already-paid status mattered but leaves the recommendation to defer CSV upload implicit.

I connect my work to an outcome by being clear about which user problem it changes, what business objective that supports, and what evidence we have after delivery. On Ledgerly Payouts, I owned the payout request workflow and the operations transaction list. The key user need was for bank operations staff to release and review payout batches without a retry paying the same person twice. That supported the business objective of preventing duplicate payouts and making batch review usable.

I recommend the user outcome to protect, then align scope and timing with the product manager, who owns those decisions. For example, when a bank asked for bulk CSV upload, I recommended keeping the already-paid status in the first release because it addressed the retry risk the operations lead raised. The product manager kept that status in scope.

After shipping one payout per request, duplicate payouts from retries stopped. The operations list also improved from about 1.8 seconds to about 400 milliseconds at p95. I would report those observed results, and avoid claiming revenue, adoption, or other outcomes we did not measure.

Haiku score: 97.5. Latency: 2636 ms. Words: 273. Tokens in/out: 5667 / 445.
Haiku criteria: relevance=10, product=10, ownership=9.5, decision=10, stakeholders=10, experience=10, natural=8.5, conciseness=8.
Haiku notes: Connects personally owned work to the bank operations job, the business objective, and two supported results. Clearly states the recommendation to leave CSV upload out and distinguishes it from the product manager's decision. The notifications aside and closing recap are unnecessary.

I connect my work to the product outcome by starting with the user who has to act on it. On Ledgerly Payouts, that is the bank operations staff who release a payout batch and need to trust that a retry does not pay the same person twice. So I ask first: what does that person have to be able to do or see after my change?

Then I tie that to the business reason. Ledgerly's objective is to stop duplicate payouts and make the operations list usable during a batch review. The work I personally carried was the payout request workflow, so that one payout per request holds even on a retry, and the operations transaction list.

I can point to evidence for two things. Duplicate payouts from retries stopped after one-payout-per-request shipped. The operations list also went from about 1.8 seconds to about 400 milliseconds at p95. I do not have a revenue number, a customer count, or an adoption rate, so I do not claim one. I would say the user-visible result and stop there.

What I own is the work until users can see it working. The roadmap, the release date, and the notifications module are not mine. When a request came in for a bulk CSV upload close to the first release, I recommended leaving it out, because the operations lead needed a clear already-paid status on retry more than another upload path. The product manager made the call and kept the already-paid status in the first release. That is the pattern I follow: I bring the user and the evidence, and the product manager confirms the business trade-off.

### HM-03 — When a product result is yours to carry, how do you decide what you will personally own until that result is visible to users?

Better model: Haiku. Difference: -8.2.
Reason: A better answers how Jordan decides what to own by defining a user-visible finish line and showing a scope recommendation he made without taking over the product manager's decision. B is more economical and stronger on shipped evidence, but its account of the decision is more general.

Luna 6 score: 84.3. Latency: 2477 ms. Words: 155. Tokens in/out: 3486 / 181.
Luna criteria: relevance=8.3, product=9.2, ownership=8.8, decision=6.5, stakeholders=8.2, experience=9.3, natural=8.6, conciseness=9.2.
Luna notes: Clearly names both owned areas, connects them to the bank operations job, and gives supported evidence of the results. It says Jordan would bring trade-offs to the product manager but does not show what he would recommend or why, so it is less concrete about how he decides what to carry.

I decide ownership by drawing a clear line between the user result I can influence and the product decisions that belong to the product manager. On Ledgerly Payouts, I owned the payout request workflow and the operations transaction list, so I carried those through implementation and checked that the intended behavior was visible in the product. For the workflow, the result I protected was that a retry would not pay the same person twice, which mattered to bank operations staff releasing payout batches. After it shipped, duplicate payouts from retries stopped. I also owned the operations list because staff needed to review a batch clearly; its p95 response time improved from about 1.8 seconds to about 400 milliseconds. I would keep the roadmap and release date with the product manager, and bring them trade-offs when scope or timing affects the user outcome. That keeps my ownership concrete without implying I make the broader product call.

Haiku score: 92.5. Latency: 2857 ms. Words: 222. Tokens in/out: 5663 / 361.
Haiku criteria: relevance=9.5, product=9.3, ownership=9.7, decision=9.4, stakeholders=8.7, experience=9.5, natural=8.2, conciseness=8.7.
Haiku notes: Gives a practical ownership rule: define what bank operations staff need to see, own the workflow through verification, and bring scope and date decisions to the product manager. The CSV trade-off makes the rule concrete. It could credit the operations lead for identifying the already-paid status as the priority and state directly that duplicate payouts from retries stopped after shipping.

Once a result is mine to carry, I decide what I own by separating the piece I can finish and check myself from the decisions that belong to the product manager. On Ledgerly Payouts, the workflow I owned was the payout request flow, so I carry the one-payout-per-request rule until bank operations staff can see it working on a live batch.

I start by asking what a user has to be able to do before the change counts. For us that was a retry showing whether the payout had already gone out, because that is the outcome the bank operations team needs during a batch review.

Then I take ownership of the parts I can build, test, and watch: the request logic, the retry handling, and the operations list that shows status. I stay on those until the duplicate-payout problem is measurably gone in the field.

What I hand back is the roadmap call and the release date. In one demo the bank asked for a bulk CSV upload close to the first release. I recommended leaving it out and keeping the already-paid status instead, and the product manager made that call.

So my rule is simple: I own the outcome in my workflow until users can see it, and I bring trade-offs to the product manager rather than setting scope myself.

### HM-04 — When a product goal is agreed but nobody has ranked the user needs inside it, how do you decide what you will do first?

Better model: Luna. Difference: 6.5.
Reason: A is stronger because it connects its ranking rule to the actual status-versus-upload decision and states what Jordan personally owned. B makes the user and business objectives more explicit, but its extra comparison introduces a trade-off the profile does not establish.

Luna 6 score: 91.8. Latency: 2727 ms. Words: 137. Tokens in/out: 3486 / 165.
Luna criteria: relevance=9.5, product=8.5, ownership=9.5, decision=9.5, stakeholders=9, experience=9.5, natural=8.5, conciseness=9.5.
Luna notes: Gives a practical ranking rule and backs it up with the supported choice to prioritize already-paid status over bulk upload. Clearly names the workflow Jordan owned and the decisions that stayed with the product manager. Could make the user’s job more explicit by naming bank operations staff and what they need to verify during a retry.

I rank the needs by how directly they affect the agreed product goal and the user’s ability to complete the core job safely. I look for evidence from the users and the workflow, then weigh urgency, dependencies, and what can be deferred without undermining that outcome. I make a recommendation and bring the trade-off to the product manager, who confirms the priority and scope.

On Ledgerly Payouts, the goal was to prevent duplicate payouts. In a demo, the bank asked for bulk CSV upload, while the operations lead said a clear already-paid status on retry mattered more for the first release. I recommended prioritizing that status and leaving the upload out, and the product manager kept it in the first release. I owned the payout request workflow, while roadmap and release-date decisions stayed with the product manager.

Haiku score: 85.3. Latency: 2168 ms. Words: 221. Tokens in/out: 5668 / 372.
Haiku criteria: relevance=8.5, product=9, ownership=8, decision=8, stakeholders=9.5, experience=8.5, natural=8, conciseness=7.5.
Haiku issues: The profile does not establish that preventing duplicate payouts and improving list speed competed for priority; the answer blurs a hypothetical comparison with the documented trade-off.
Haiku notes: Names the users and business objectives and offers a useful rule: prioritize by the cost of getting it wrong. The supported demo example makes the recommendation concrete. It distinguishes Jordan’s recommendation from the product manager’s decision but does not say which workflow Jordan would own.

When a product goal is agreed but nobody has ranked the user needs inside it, I would not start with the build. I would first name the user, the job they are trying to get done, and the business objective the goal is supposed to move.

On Ledgerly Payouts, the users are bank operations staff, and the objective was to stop duplicate payouts and make the operations list usable during a batch review. Those two needs pull in different directions, so the ranking matters.

My working rule is to rank by the cost of getting it wrong for the user. A retry that pays someone twice is worse than a slow list, so that goes first.

Then I bring the ranked list to the product manager. We agree the order together, because the product manager owns the roadmap and the release date, not me.

In one demo, the bank asked for a bulk CSV upload close to the first release. The operations lead said the first release needed a clear already-paid status on retries. I recommended leaving the upload out, and the product manager kept the already-paid status in the first release.

After that, duplicate payouts from retries stopped once one-payout-per-request shipped. So my part is recommending the order and protecting the user outcome, and the product manager confirms the call.

### HM-05 — How do you choose between a requirement that protects a workflow users already depend on and a requirement that opens a new business opportunity, when you can finish only one?

Better model: Luna. Difference: 0.3.
Reason: B is stronger overall because it stays focused on the actual scope decision and the user outcome. A gives the sharper test for when a new opportunity might win, but dilutes it with an unrelated performance metric and a repeated handoff. Both correctly leave scope and dates with the product manager.

Luna 6 score: 88.8. Latency: 2572 ms. Words: 167. Tokens in/out: 3492 / 199.
Luna criteria: relevance=9.5, product=9, ownership=8, decision=8.5, stakeholders=9, experience=9.5, natural=8.5, conciseness=9.
Luna issues: Says a new opportunity can win, but does not give a concrete condition that would make it win.; Owns the recommendation without saying what Jordan would personally deliver.
Luna notes: A focused answer that ties the recommendation to safe payout retries and uses the actual demo decision. It keeps priority and timing with the PM and distinguishes the status decision from the outcome of the one-payout-per-request workflow.

I would first protect the workflow users depend on when a failure there could undermine the core job of the product, then weigh the new opportunity against that user risk and the business objective. I would recommend a trade-off based on impact, urgency, and what can safely be deferred, and take that recommendation to the product manager to confirm the priority and timing.

On Ledgerly Payouts, the choice was between a bulk CSV upload and a clear already-paid status when a payout request was retried. The operations lead said the status mattered for the first release, because staff needed to know a retry would not pay someone twice. I recommended deferring the upload, and the product manager kept the status in the release. After the one-payout-per-request workflow shipped, duplicate payouts from retries stopped.

I would not treat that as a blanket rule to always defer new opportunities. I would make the risk and trade-off explicit, then let the product manager confirm the business priority and release date.

Haiku score: 88.5. Latency: 3475 ms. Words: 292. Tokens in/out: 5678 / 483.
Haiku criteria: relevance=9, product=9, ownership=8, decision=9.5, stakeholders=9.5, experience=9, natural=8, conciseness=7.
Haiku issues: The list-latency metric is supported but unrelated to the choice.; The separate discussion of the retry fix blurs the actual scope choice: already-paid status versus bulk CSV upload.; The closing repeats the PM handoff.
Haiku notes: Gives a practical test: compare the harm to the existing workflow with what the opportunity unlocks and what waiting costs. The demo grounds the recommendation, and the PM's authority is clear. It says what Jordan owns in the decision, but not what he would own in delivering the chosen work.

The way I choose is to start with who gets hurt if we miss each one. A workflow people already depend on is a promise we have already made, so breaking it costs trust right away. A new opportunity is a bet, and the cost of waiting is usually smaller and easier to recover from.

On our Ledgerly Payouts work, the protecting side was the one-payout-per-request fix. Bank operations staff were releasing batches that could pay the same person twice on a retry, and that is the outcome I would protect first. After that shipped, duplicate payouts from retries stopped, and the operations list dropped from about 1.8 seconds to about 400 milliseconds at p95.

When a new opportunity competes with that kind of fix, I look at three things. I ask whether the existing workflow is failing right now or only has a known limit. I ask what the new piece unlocks and how fast it decays if we wait a release. And I ask whether one of them can be made smaller to cover both.

In one demo, a bank asked for a bulk CSV upload close to the first release. The operations lead said what the first release needed was a clear already-paid status on retry, not another upload path. I recommended leaving the upload out for that release. The product manager made the final call and kept the already-paid status in.

I do not own the roadmap or the release date, so my part is to recommend which user outcome to protect and say why, and the product manager confirms the trade-off. I would bring the competing options, the user impact of each, and what we would be giving up, then let the product manager decide the order.

### HM-06 — How do you handle a product trade-off when the simpler experience for users would miss a business goal you were asked to hit?

Better model: Luna. Difference: 5.3.
Reason: B answers the hypothetical more directly and concisely by looking for a way to preserve both outcomes before choosing a trade-off. A more explicitly names the bank operations user and connects retry safety to trust in the batch. Both respect the PM's authority and cite a supported result, but neither spells out Jordan's delivery responsibility, and the shared example is a scope decision rather than an exact match for the hypothetical.

Luna 6 score: 84.8. Latency: 2061 ms. Words: 157. Tokens in/out: 3485 / 188.
Luna criteria: relevance=8.5, product=8, ownership=7.5, decision=9, stakeholders=9, experience=9, natural=8.5, conciseness=9.
Luna issues: Does not name personal ownership of the payout request workflow or operations list.; The CSV example does not establish that a simpler user experience would miss the business goal.
Luna notes: Gives a practical approach: look for the smallest change that meets the business goal without sacrificing the user benefit, then recommend a trade-off if the conflict remains. The example is accurate as a scope decision, but calling it the same conflict overstates the fit. Jordan's recommendation and the PM's authority are clear; what Jordan would personally own beyond the recommendation is not.

I would first make the conflict explicit: which user outcome the simpler experience protects, and what business goal the requested change is meant to achieve. I would look for the smallest change that can meet the goal without undermining that user outcome, and explain what we would be giving up. If the goals still conflict, I would recommend a clear trade-off and take it to the product manager, who confirms scope and timing.

That is how I handled a request for bulk CSV upload in Ledgerly Payouts. The bank asked for it, but the operations lead said the first release needed to show clearly when a retry had already been paid. I recommended leaving the upload out so the first release could focus on that safer batch-review experience. The product manager kept the already-paid status in the release. After one-payout-per-request shipped, duplicate payouts from retries stopped. I made the recommendation; the product manager owned the release decision.

Haiku score: 79.5. Latency: 2336 ms. Words: 226. Tokens in/out: 5666 / 377.
Haiku criteria: relevance=7.5, product=8.5, ownership=7, decision=7.5, stakeholders=9, experience=9, natural=7, conciseness=7.
Haiku issues: Does not name personal ownership of the payout request workflow or operations list.; The CSV example shows a scope trade-off, not that the simpler experience would miss the business goal.; The closing outcome repeats the timing without adding clarity.
Haiku notes: Connects retry safety to bank operations staff's trust in a batch and makes a grounded recommendation to defer CSV upload. It distinguishes recommendation from roadmap and release authority, but never says which product work Jordan personally owns. It also shifts the question toward trust versus shipping speed, a tension the example does not establish.

When the simpler experience would miss a business goal, I start by naming the user outcome we cannot give up, and the business goal we were asked to hit.

On Ledgerly Payouts, the users are bank operations staff, and the outcome we protect is that a retry never pays the same person twice.

Then I look at what the simpler version actually costs. If it weakens that protection, I say so plainly and I do not build around it.

A real example: the bank asked for a bulk CSV upload close to the first release. Their operations lead told us the first release needed a clear already-paid status when a request is retried, not another upload path.

I recommended leaving the upload out. That was a trade-off, because the bank wanted the upload and it would have looked like progress.

I did not own the roadmap or the release date. I put the recommendation in front of the product manager, who kept the already-paid status in the first release.

The trade-off I weigh is the user's trust in the batch against the speed of what we ship. I give up the feature that does not protect that trust, and I make sure the product manager and the operations lead both see what we are deferring.

After that release, duplicate payouts from retries stopped after one-payout-per-request shipped.

### HM-07 — How do you align product, business, and delivery interests when each one wants a different outcome from the same release and you do not run the team?

Better model: Luna. Difference: 10.
Reason: A is stronger because it explains how Jordan would make the trade-off, involve delivery, and follow through without inventing stakeholder positions. B gives the PM a useful decision frame, but weakens its example by assigning positions the profile does not support.

Luna 6 score: 90.3. Latency: 2634 ms. Words: 161. Tokens in/out: 3490 / 191.
Luna criteria: relevance=9.5, product=8.5, ownership=8.5, decision=9.5, stakeholders=9, experience=9.5, natural=8.5, conciseness=9.5.
Luna notes: Gives a practical way to reconcile competing interests and grounds it in the supported CSV trade-off. It separates Jordan’s recommendation and delivery work from the PM’s scope decision. Naming the payout workflow as his area of ownership would make his contribution more concrete.

I would make the disagreement concrete by separating what each side wants from the outcome the release needs to protect. I would listen to product’s view of the user need, business’s objective, and delivery’s constraints, then recommend the smallest release that protects the highest-priority user outcome without hiding the cost or risk.

On Ledgerly Payouts, a bank asked for bulk CSV upload close to the first release, while the operations lead said clear already-paid status on retries mattered more. I recommended deferring the upload so the release could protect the goal of preventing duplicate payouts. I brought that recommendation to the product manager, who confirmed the scope; I did not set the release date or own the roadmap.

I would keep delivery involved in the trade-off and make the consequences clear, then own my part through implementation and validation. If the business or product priority still conflicts, I would surface the options and ask the product manager to confirm the decision.

Haiku score: 80.3. Latency: 2788 ms. Words: 257. Tokens in/out: 5668 / 414.
Haiku criteria: relevance=8.5, product=8.5, ownership=8, decision=9, stakeholders=6.5, experience=8, natural=7.5, conciseness=7.
Haiku issues: Attributes the CSV request to the business side and a scope objection to delivery; the profile only establishes that the bank requested the upload and the operations lead prioritized already-paid status.; States that the PM owns the roadmap; the profile establishes that Jordan does not and that scope and dates go through the PM, but does not identify the roadmap owner.
Haiku notes: Clearly identifies bank operations staff and explains what to bring to the PM: user impact, deferred scope, and delivery cost. The duplicate-payout result supports the priority, but the list-speed metric does not help explain this release decision. Jordan describes owning the recommendation but does not say what delivery work he would own.

The way I align them is to start from the user outcome we are protecting, because on Ledgerly that is what the bank's operations staff actually depend on. Product, business, and delivery each want something different from the same release, so I bring each one the same facts and ask which outcome the release has to protect first.

I do not own the roadmap or the release date on this product. The product manager does. So my job is to make the trade-off visible and recommend one option, not to make the call myself.

A good example is the bulk CSV upload the bank asked for close to our first release. The business wanted it, the delivery side saw it as more scope, and the operations lead needed clear status when a request is retried. I recommended we leave the upload out and focus on the already-paid status. The product manager agreed and kept that status in the first release.

What I personally carried was the recommendation and the evidence behind it. What stayed with the product manager was the scope and the date. Once one-payout-per-request shipped, duplicate payouts from retries stopped, and the operations list went from about 1.8 seconds to about 400 milliseconds at p95. Those are the results I can point to.

When interests really conflict, I take the outcome to the product manager with the user impact, what we would defer, and what it would cost delivery. Then I let that person make the final call and confirm it with the business side.

### HM-08 — How do you change what you will build next when customer feedback reaches you through someone else, and you did not hear it yourself?

Better model: Luna. Difference: 11.3.
Reason: A gives the stronger answer to the hypothetical because it explains what Jordan would verify before changing his work. B is more explicit about what he owns and why the upload should wait, but it relies on an unsupported retelling of the demo as a secondhand-feedback case.

Luna 6 score: 84.8. Latency: 2247 ms. Words: 175. Tokens in/out: 3486 / 206.
Luna criteria: relevance=8.5, product=8.5, ownership=7.5, decision=8.5, stakeholders=9, experience=9, natural=8, conciseness=9.
Luna issues: The demo illustrates the trade-off, but Jordan heard the feedback directly, so it is not an example of handling secondhand feedback.; Credits the already-paid status too directly with preventing duplicate payouts; the supported prevention outcome belongs to the one-payout-per-request workflow.
Luna notes: Gives a practical way to verify secondhand feedback: ask for the customer's wording, workflow context, and frequency before recommending a change. Connects the priority to bank operations staff and leaves scope and timing with the product manager. It could name the payout request workflow as the work Jordan would personally change.

I would not change the next thing I build based only on a secondhand comment; I would first confirm what the customer actually needed and what was happening in their workflow. I would ask the person who heard it for the customer’s wording, the context, and how often the problem occurs, then check it against the product’s intended user outcome.

For example, in a demo for Ledgerly Payouts, the operations lead said the first release needed a clear already-paid status when a payout request was retried, rather than a bulk CSV upload. The product manager was present, so I could validate the feedback directly. I recommended prioritizing that status because it protected bank operations staff from duplicate payouts during batch review. The product manager kept it in the first release.

If feedback reaches me indirectly, I would bring the evidence and my recommendation to the product manager, who owns the roadmap and release date. I would adjust the work I own once the priority is confirmed, and leave changes to scope or timing with them.

Haiku score: 73.5. Latency: 2751 ms. Words: 272. Tokens in/out: 5667 / 444.
Haiku criteria: relevance=6, product=8.5, ownership=8, decision=8, stakeholders=6.5, experience=7, natural=7, conciseness=6.5.
Haiku issues: Recasts the shared demo as feedback Jordan did not hear firsthand, which the profile does not support.; Claims a specific sequence in which changing how retries were reported was Jordan's next implementation step; the profile establishes workflow ownership, not that sequence.
Haiku notes: Makes a clear case for leaving out the upload, names the workflow Jordan owns, and leaves the product call with the product manager. The actual process for assessing secondhand feedback is thin, and the notifications and metrics asides distract from it.

When feedback reaches me second-hand, I don't change the roadmap on it alone. I first find out what the feedback actually says and who heard it.

The clearest case I can point to is the Ledgerly Payouts demo. The bank asked for a bulk CSV upload close to the first release. The operations lead was the one who said the first release needed a clear already-paid status when a request is retried, not another upload path. I was not the one who heard that first-hand; the product manager was in the room, and I took it as the signal that mattered.

So I recommended leaving the upload out of the first release. I told the product manager why: the duplicate-payout problem was the thing the operations team actually needed solved, and an upload path would not fix it. The product manager made the call and kept the already-paid status in the first release. That decision was theirs, not mine.

What I owned was the work on the payout request workflow, so the next thing I changed was how a retry gets reported back to operations, within that scope. I did not reshape the notifications module or the release date, because those were not mine to move.

The outcome I can point to is that duplicate payouts from retries stopped after one-payout-per-request shipped. I can't claim a revenue or adoption number, because none is recorded for this.

If feedback reaches me secondhand, my move is to check it with the person who heard it, recommend the change inside my own area, and take the product call to the product manager who owns it.

### HM-09 — When the product goal, the delivery expectation, and the people available cannot all be met, which one do you protect and how do you decide?

Better model: Luna. Difference: 5.8.
Reason: Both protect the user outcome and use the CSV trade-off to show what they would defer. A is clearer about what Jordan would deliver and which decisions stay with the product manager. B better distinguishes the duplicate-prevention guarantee from the already-paid status and cites a supported result, but is less precise about decision authority and personal ownership.

Luna 6 score: 92.8. Latency: 2036 ms. Words: 166. Tokens in/out: 3489 / 191.
Luna criteria: relevance=9.5, product=9, ownership=10, decision=9.5, stakeholders=8.5, experience=9.5, natural=8.5, conciseness=9.5.
Luna notes: Protects the user outcome, recommends the smallest viable scope with the people available, and leaves scope and timing decisions with the product manager. Clearly names the workflow Jordan owns. The demo example would be stronger if it credited the operations lead and distinguished the status users see from the workflow that prevents duplicate payouts.

I would protect the user outcome first, and make the delivery trade-off explicit rather than quietly lowering quality or assuming more people will appear. I would look at the harm if that outcome is missed, what is essential for a safe and usable first release, and what can be deferred without undermining it. Then I would recommend the smallest scope that protects that outcome and take the impact on timing or scope to the product manager, who confirms the product decision and release date.

On Ledgerly Payouts, the key outcome was letting bank operations staff see that a retried payout had already been paid, so they could avoid a duplicate. When a bulk CSV upload was requested near the first release, I recommended leaving it out because it did not address that immediate need. The product manager kept the already-paid status in scope. My responsibility was to explain the user impact and deliver the workflow I owned; I did not set the release date or roadmap.

Haiku score: 87. Latency: 2554 ms. Words: 217. Tokens in/out: 5670 / 340.
Haiku criteria: relevance=9, product=9.5, ownership=7.5, decision=9, stakeholders=8.5, experience=8.5, natural=8.5, conciseness=8.5.
Haiku issues: The opening implies shared authority over dates and staffing that the profile does not establish. The later clarification that Jordan recommends and the product manager makes the final call partly corrects this.
Haiku notes: Explains why retry safety matters to bank operations staff and uses a supported outcome. Gives a practical basis for cutting scope, but repeats the product manager's role without clearly stating what Jordan would personally own and deliver.

When the goal, the date, and the people cannot all be met, I protect the user outcome first, and then I decide the date and people questions with the product manager.

For our payouts product, the people using it are bank operations staff who release batches and need to trust that a retry does not pay the same person twice. So if we have to cut, I would protect that one-payout-per-request guarantee before a second feature or a faster date.

I decide this by asking three things. Which user harm is worst if we ship without it? Which piece can we defer without leaving operations unable to review a batch? And what does the product manager need to know to make the final call?

I do not own the roadmap or the release date, so I recommend and the product manager confirms. In one demo the bank asked for a bulk upload close to the first release. I recommended leaving it out and keeping the already-paid status instead, and the product manager agreed.

What I can point to is the result: duplicate payouts from retries stopped after that guarantee shipped. I would make the same call again, and I would bring the trade-off to the product manager early so the team is not surprised near the date.

### HM-10 — After a product result misses what users needed, how do you account for your part and what do you change in how you choose the next piece of work?

Better model: Haiku. Difference: -9.
Reason: B is stronger because it explains what Jordan would check after a miss and how that evidence would change his next recommendation. A is concise and clearer about who confirms priority, but its next-work approach is more general. Neither answer claims an actual product failure or invents a metric.

Luna 6 score: 83. Latency: 2352 ms. Words: 152. Tokens in/out: 3491 / 177.
Luna criteria: relevance=8.5, product=8, ownership=8.5, decision=8, stakeholders=8, experience=9, natural=8, conciseness=9.
Luna issues: Uses a demo prioritization example that did not follow a missed result, though it does not present the demo as a failure.
Luna notes: Owns mistaken assumptions and recommendations, and leaves priority confirmation with the product manager. The status-versus-upload trade-off is grounded, but the answer could say how Jordan would verify the next choice with operations staff before building.

I would first own the part I can influence: whether I understood the user’s problem and made the need clear enough before I recommended or built a solution. I would compare what users needed with what we delivered, and be direct about where my assumptions or prioritization were wrong.

On Ledgerly Payouts, an operations lead said the first release needed a clear already-paid status on retries more than a bulk CSV upload. I recommended protecting that outcome, and the product manager confirmed it for the release. That is a case where user feedback changed how I judged the work.

For the next piece, I would make the user’s most important job and the risk of getting it wrong explicit before comparing requests. I would prioritize the work that addresses the clearest user need and the product objective, then bring the recommendation and any trade-off to the product manager to confirm the priority.

Haiku score: 92. Latency: 2884 ms. Words: 234. Tokens in/out: 5667 / 349.
Haiku criteria: relevance=9.5, product=9.5, ownership=9, decision=9, stakeholders=9.5, experience=9, natural=8.5, conciseness=8.5.
Haiku issues: The demo example illustrates the decision rule, not an actual response to a missed result.; “We decide the order together” slightly blurs the distinction between Jordan recommending a priority and the product manager making the final call.
Haiku notes: Connects accountability to the payout workflow and operations list Jordan owned. Makes the next decision concrete: check what staff actually did, define what would prove the outcome before building, and take the evidence and recommendation to the product manager. The opening about blame sounds slightly defensive.

When a product result misses what users needed, I start by checking my own part before I blame the team or the spec. In our payouts product, the first thing I look at is whether the workflow I owned still let a retry pay the same person twice, or whether the operations list still forced staff to guess what had already gone out.

I trace the miss back to the decisions I made. Did I recommend a path that looked finished on the demo but did not protect the user outcome? I am honest about that part, because the recommendation was mine even when the product manager made the final call.

Then I talk to the people who saw the result in real use. For us, that means the bank's operations staff and the operations lead. I want to hear what they actually did, not what they said they would do.

For the next piece of work, I change how I choose it. I start from the user outcome we are protecting, and I ask what would prove that outcome before we build anything more. In the batch-review case, a clear already-paid status mattered more than another upload path, and I would push that question earlier.

I do not set the roadmap or the release date. So I bring the evidence and my recommendation to the product manager, and we decide the order together.
