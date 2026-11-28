# Client round — Luna 6 vs Haiku

Run folder: `E:\Taufique\Product\Crack\website\benchmarks\client-luna-vs-haiku\results\optimized`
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
| Average score | 90.5 | 84.3 |
| Wins | 9 | 1 |
| Fabrication flags | 0 | 0 |
| Average words | 115 | 163 |
| Average latency (ms) | 1610 | 1912 |
| Average total tokens | 3409 | 5565 |
| Input tokens (sum) | 32770 | 53222 |
| Output tokens (sum) | 1324 | 2425 |
| Estimated cost (USD) | n/a | n/a |

Pricing note: `LUNA_INPUT_USD_PER_1M`, `LUNA_OUTPUT_USD_PER_1M`, `HAIKU_INPUT_USD_PER_1M`, and `HAIKU_OUTPUT_USD_PER_1M` are not set, so cost is unavailable rather than guessed.

## Criterion averages (weighted points)

| Criterion | Weight | Luna 6 | Haiku |
|---|---:|---:|---:|
| Relevance to the client-related question | 20 | 18.6 | 17.9 |
| Client communication and clarity | 15 | 13.3 | 12.3 |
| Requirement understanding and clarification | 15 | 12.8 | 12.8 |
| Client expectation management | 15 | 14.2 | 12.5 |
| Practical judgment and problem-solving | 15 | 12.9 | 12.7 |
| Experience-based personalization | 10 | 9.9 | 8.9 |
| Professional and natural communication | 5 | 4.1 | 3.9 |
| Completeness and conciseness | 5 | 4.6 | 3.4 |

## Category averages

| Category | Luna 6 | Haiku |
|---|---:|---:|
| Disagreement with a client recommendation | 92.2 | 91.9 |
| Infeasible client expectations | 94.3 | 76.0 |
| Client date versus the estimate | 91.3 | 84.5 |
| Progress updates to a client | 90.5 | 90.0 |
| Work outside the agreed scope | 92.0 | 93.8 |
| Acceptance criteria with a client | 87.3 | 83.5 |
| Escalating a client concern | 90.0 | 70.8 |
| Refusing an early date promise | 93.8 | 90.8 |
| Leaving a client meeting aligned | 86.5 | 80.5 |
| Following up on a client concern | 86.8 | 81.0 |

## Question comparison

### CL-01 — How do you handle a client who disagrees with your proposed solution?

Better model: Luna. Difference: 0.3.
Reason: A is more concise and better grounded in the profile, with a direct example of what Jordan would say. B is more conversational and more specific about the next step, but adds an unsupported detail to the bank example.

Luna 6 score: 92.2. Latency: 1862 ms. Words: 141. Tokens in/out: 3255 / 163.
Luna notes: Gives client-facing wording, checks the desired outcome and what is still open, and uses the supported bank example. The follow-up is a little vague: it says to align with the product manager but not what Jordan would take to that conversation or report back to the client.

I would acknowledge the concern, clarify what the client is trying to achieve, and explain the trade-off in plain language before recommending a next step.

I would say, “I understand why that solution may not meet your need. Can we clarify what outcome matters most, what we have already agreed for this release, and what is still open? Then I can explain the options and recommend the best fit.”

In a weekly demo with the partner bank, they asked for bulk CSV upload close to the first release. The operations lead said a clear already-paid status on a retry mattered more than another upload path, so I agreed to keep the upload out and focus on that status.

I would not promise a scope change or delivery date myself; I would align with the product manager, who handles scope and dates.

Haiku score: 91.9. Latency: 2126 ms. Words: 187. Tokens in/out: 5287 / 281.
Haiku issues: Unsupported claim that the CSV decision was confirmed with the product manager.
Haiku notes: Gives a concrete next step: restate the concern, explain what the proposal covers, and take the alternative to the product manager without committing. It repeats the commitment boundary, and the profile establishes that the product manager attended demos, not that the decision was confirmed with them.

I start by asking the client what outcome they need from this, and I make sure I understand the concern before I defend the design. Once I have that, I explain the trade-off in plain words, the way I would to their operations lead. I do not agree to a change on my own, because scope and dates go through our product manager.

We usually handle this in our weekly demo. In one of those, the bank asked for a bulk CSV upload close to the first release. Their operations lead said the first release really needed a clear already-paid status when a request is retried, not another upload path. I agreed to leave the upload out and keep the already-paid status, and we confirmed that with the product manager in the room.

So my next step is to restate the client's concern back to them, show what the proposed solution does and does not cover, and offer to take the alternative to the product manager before anyone commits to a date. I would not promise a change or a timeline the product manager has not approved.

### CL-02 — What would you do if the client's expectations were technically infeasible?

Better model: Luna. Difference: 18.3.
Reason: A gives the client a clearer path forward: confirm the need, explain what is feasible, and follow up after aligning with the product manager. B also avoids committing to a date, but its speculative example and unfinished anecdote weaken an otherwise practical response.

Luna 6 score: 94.3. Latency: 1516 ms. Words: 94. Tokens in/out: 3253 / 110.
Luna notes: Clarifies the client's goal and existing commitments, explains the trade-off in client-facing language, and gives a clear next step through the product manager without promising scope or a date.

I would explain the constraint plainly and offer a feasible way to meet the underlying need. I would first clarify what outcome the client needs, what is already agreed, and what is still uncertain. I would say, “I do not want to promise something we cannot reliably deliver; here is what we can support, and here is the trade-off.” I would not commit to a scope change or date myself. I would align with the product manager, then return to the client with a realistic recommendation and when they can expect a firm update.

Haiku score: 76. Latency: 1797 ms. Words: 142. Tokens in/out: 5283 / 227.
Haiku issues: The hypothetical payout example introduces an unsupported assumption that the bulk path skips the status check. The profile does not establish that the bank's CSV request was unsafe or technically infeasible.; Exceeds the spoken word target and ends without completing the bank-demo example.
Haiku notes: Separates the requested feature from the underlying goal and respects the product manager's role. It restates the goal without explicitly checking it and does not say what the client will hear next.

If the client's expectation is technically infeasible, I would not say yes to it in the room, and I would not say no flatly either. I would restate what they are trying to achieve, because a date or a feature is usually a means to an outcome.

I would tell them plainly that as described it cannot be delivered safely, and explain the trade-off in their terms. For example, a payout that must never go out twice cannot be guaranteed by a bulk path that skips the status check.

Then I would bring two or three options to the product manager, who owns scope and dates, before the client hears a commitment. I would not promise a date myself.

On our Ledgerly work, a similar pattern came up when the bank asked for a bulk CSV upload close to the first release

### CL-03 — The client wants a feature delivered in two days, but your estimate is one week. What would you do?

Better model: Luna. Difference: 6.8.
Reason: Both answers stay within Jordan's role and focus on the client's immediate need. A keeps the smaller release conditional on validation; B gives a clearer follow-up time but promises certainty before the work and timing have been checked.

Luna 6 score: 91.3. Latency: 2067 ms. Words: 148. Tokens in/out: 3263 / 170.
Luna issues: Repeats the no-commitment point.; Does not explicitly ask what the client could defer.
Luna notes: Declines the two-day commitment, checks what is driving the deadline, and validates a smaller option with the product manager before discussing dates. It would be clearer to tell the client directly that the current estimate for the full feature is one week.

I would tell the client, “I understand the two-day need, but based on the current estimate, I cannot commit to the full feature in that time. I will check whether a smaller, useful scope can meet the immediate need, and I will bring back a realistic option before we agree on a date.”

I would clarify what outcome is driving the urgency, what scope is already agreed, and what is still open. Then I would review the estimate and trade-offs with the product manager, since scope and dates go through them and I do not set the client commitment alone.

I would not promise the two-day delivery or imply that the full feature can be completed faster without validating the work. I would align with the product manager on the feasible scope and timing, then explain the recommendation to the client so we agree on the next step.

Haiku score: 84.5. Latency: 2097 ms. Words: 170. Tokens in/out: 5294 / 254.
Haiku issues: Unsupported end-of-day commitment to a confirmed plan and date.; Proposes a smaller release without first making clear that its feasibility needs to be checked.
Haiku notes: Asks what the client needs by the deadline and correctly involves the product manager. The closing line promises a confirmed plan and date by end of day without knowing whether either can be confirmed. A check-in with options or a status update would be more realistic.

I would not agree to two days on the spot. I would first say to the client, "I want to get this right for you, so let me confirm what the two days needs to cover."

Then I would clarify three things: what outcome they need by that date, what is already agreed in scope, and what is still unknown in the estimate.

Often the two-day ask can be met by a smaller first release. I would propose that option so they get something useful sooner.

I would not promise the full one-week scope in two days. I also would not commit a date alone, since scope and dates go through the product manager.

So I would bring the product manager into the conversation before the client hears a firm answer. Together we can present the trade-off, the smaller option, and the full timeline.

The next step I would say to the client is: "We will come back to you by end of day with a confirmed plan and date."

### CL-04 — How will you keep the client updated on progress?

Better model: Luna. Difference: 0.5.
Reason: Both answers make the weekly demo useful. A is stronger on asking what the bank needs to decide and communicating slips early. B is more concise and more precise about Jordan's authority, without adding unsupported details about the past demo.

Luna 6 score: 90.5. Latency: 1709 ms. Words: 122. Tokens in/out: 3251 / 138.
Luna notes: Gives a concise example of what Jordan would say, makes open decisions visible, and closes with an agreed next step. It stays within his authority but could be more explicit about asking what the client needs from the update and flagging material changes between demos.

I would keep the client updated through the weekly demos with the product manager, showing what is progressing, what is ready to review, and any open decisions. I would say, “Here is what has changed since our last demo, and here is what we still need to confirm before moving ahead.” I would clarify whether the work still supports the agreed priority and make any risks or scope questions clear rather than implying they are already resolved. If the update involves a date or a scope change, I would align with the product manager before communicating a commitment, since I do not set those independently. I would end each update by confirming the immediate next step with the client and product manager.

Haiku score: 90. Latency: 2119 ms. Words: 197. Tokens in/out: 5278 / 299.
Haiku issues: Adds unsupported product-manager confirmation to the historical CSV decision.; Implies scope and dates are confirmed in the demo; the profile only says they go through the product manager.
Haiku notes: Gives the bank a clear weekly cadence, asks what the operations lead needs to decide, and flags slips early rather than waiting for the next demo. The CSV example is relevant, but the profile does not say the product manager confirmed that decision.

I would keep the client updated with a short, regular rhythm tied to the work they can see.

We run a weekly demo with the partner bank's technical team, and the product manager joins so scope and dates are confirmed in the room. Before each demo I would send a short written note listing what changed, what is still open, and what they will see next. That way nobody is surprised by the meeting.

I would also ask the operations lead what they need to decide on, because the update should answer that question first. If a request falls outside what was agreed, I would not commit to it on the call. I would say we will take it to the product manager and come back with a clear answer.

When something slips, I would tell the client early, explain the impact in plain words, and propose the next step. Last time, a bulk upload request came up in a demo, and we agreed to keep the already-paid status instead, with the product manager confirming that scope.

The goal is that the client always knows where things stand, what to expect next, and who owns each decision.

### CL-05 — How do you respond when a client asks for additional work that sits outside the agreed scope?

Better model: Haiku. Difference: -1.8.
Reason: Both answers respect Jordan’s role and avoid unsupported commitments. A grounds its response in the actual bank demo. B is slightly stronger on the hypothetical: it makes the discovery step more explicit and specifies what Jordan would document before following up.

Luna 6 score: 92. Latency: 1690 ms. Words: 141. Tokens in/out: 3259 / 163.
Luna notes: Gives client-facing wording, avoids promising scope or dates, and uses the supported bank demo to show why clarifying the need matters. It would be stronger if the quoted reply asked what outcome the client needs.

I would acknowledge the request, clarify what the client is trying to achieve, and separate that need from the scope already agreed. I would say, “I understand why the additional work would be useful. I will confirm what it changes and align with the product manager before we treat it as part of the release.”  
I would not promise a scope change or a delivery date, because those decisions go through the product manager. In our weekly demo, the partner bank asked for a bulk CSV upload close to the first release. The operations lead clarified that the immediate need was a clear already-paid status when a request was retried, so we kept that priority and left the upload out.  
I would bring the request and its impact to the product manager, then communicate the agreed next step to the client.

Haiku score: 93.8. Latency: 2041 ms. Words: 160. Tokens in/out: 5292 / 233.
Haiku notes: Confirms the request and current scope, asks about the desired outcome, and checks whether an in-scope option would meet it. The follow-up is concrete, though 'whatever decision we reached' is a vague closing phrase.

If a client asks for work outside what we agreed, I would not say yes on the spot. I would first restate what they are asking for and what is already in scope, so we are talking about the same thing.

I would tell them plainly that this is new work and that I cannot commit it myself. Scope and dates go through the product manager on our side, so I would bring that person in before anything is promised.

In the meantime, I would ask what outcome they need from the change. Sometimes a smaller option inside the current scope solves the problem, and that is worth raising before we add anything.

My next step would be to write up the request with the client's words, what it would affect, and the open question on timing. We would take that to the product manager and come back to the client with a clear answer and whatever decision we reached.

### CL-06 — How do you agree acceptance criteria with a client before work starts?

Better model: Luna. Difference: 3.8.
Reason: A is the stronger spoken answer: it stays within the target and respects Jordan’s role. B gives a more concrete way to reach agreement before work starts, but it is overlong, incomplete, and less precise about the bank example.

Luna 6 score: 87.3. Latency: 1518 ms. Words: 103. Tokens in/out: 3253 / 118.
Luna notes: Uses the bank example accurately and gives the client a clear way to separate must-haves from extras. It would be stronger if Jordan said how he would record the observable criteria and confirm agreement with the client before work starts.

I agree acceptance criteria with the client by clarifying the outcome they need and what is essential for the release. I would say, “Let us define what must be true for this work to be accepted, and separate that from additional requests.” Then we make the criteria observable and confirm any open scope or delivery implications with the product manager before I communicate a commitment. I would not promise a date or scope change on my own. In a weekly demo, the bank prioritized a clear already-paid status on retries over a bulk upload, so we kept the release focused on that need.

Haiku score: 83.5. Latency: 1743 ms. Words: 149. Tokens in/out: 5284 / 227.
Haiku issues: Exceeds the spoken length target.; Ends mid-sentence.; Attributes the bulk-upload request to the operations lead; the profile attributes the request to the bank and identifies the lead as the person who prioritized the already-paid status.
Haiku notes: Asks what the client assumes is included, what counts as a pass, and who signs off. Writing down the criteria and confirming them with the client is a practical next step. Same-meeting confirmation is better framed as a goal than a certainty.

I would start by asking the client what outcome they need from the release, and what they are already assuming is included. Then I would write down the acceptance criteria in their words, so we both see the same list before any build starts.

Right now my role on Ledgerly Payouts is to join the weekly demos with the product manager, and scope and dates go through the product manager. So I would not agree the final criteria alone. I would take the draft to the product manager and confirm it with the client in the same meeting.

For each criterion, I would ask what a pass looks like and who signs it off. In one of our demos, the bank's operations lead asked for a bulk upload, and we agreed to drop it in favor of a clear already-paid status on retries. That is the kind of tr

### CL-07 — When a client concern is bigger than what you can resolve yourself, how do you escalate it and what do you tell the client?

Better model: Luna. Difference: 19.2.
Reason: A gives a complete, role-appropriate escalation and distinguishes a status update from a resolution. B has a useful restatement step, but its client-facing promise undercuts its caution about commitments.

Luna 6 score: 90. Latency: 1255 ms. Words: 83. Tokens in/out: 3266 / 98.
Luna notes: Clarifies the outcome the client needs and what is already agreed, takes that context to the product manager, and promises an update rather than a fix or delivery date. It could be more useful to agree on a check-in time with the product manager.

I would tell the client, “I understand the concern, and I will take it to the product manager so we can confirm the right response. I will come back with a clear update, but I will not promise a resolution or date before we have aligned.” I would clarify what outcome they need, what is already agreed, and what remains uncertain, then share those details with the product manager. Since scope and dates go through them, I would align before communicating any commitment.

Haiku score: 70.8. Latency: 1753 ms. Words: 153. Tokens in/out: 5300 / 227.
Haiku issues: Promises a clear answer by a deadline without showing that the timing was agreed.; Exceeds the spoken length target and ends mid-sentence.
Haiku notes: Restating the concern and involving the product manager are sound, but confirming the problem is not the same as asking what outcome the client needs. A check-in is reasonable; promising a clear answer by a deadline before confirming one is not.

If a client concern is bigger than what I can resolve myself, I stop and make sure the right person hears it before the client gets any commitment from me.

First, I restate the concern back to the client in plain words, so we agree on what the problem actually is.

Then I tell them what I can do right now and what I cannot promise, usually a date, a scope change, or a fix I do not own.

I do not set scope or dates on my own. On Ledgerly Payouts, those go through the product manager, so I bring that person into the conversation or take the issue to them directly.

With the client, I say something like: "I want to be accurate with you here. I am taking this to the product manager today, and you will hear a clear answer from us by a specific day." Then I make

### CL-08 — A client asks you to promise a date before the work is understood. What do you say?

Better model: Luna. Difference: 3.
Reason: B is slightly stronger because it separates an update, an estimate, and a delivery commitment. A does more to uncover the client's timing needs and gives a more concrete next step, but it implies a firm date will follow before the unknowns are resolved. Both respect Jordan's role and avoid inventing experience.

Luna 6 score: 93.8. Latency: 1591 ms. Words: 122. Tokens in/out: 3453 / 138.
Luna notes: Gives a clear client-facing response, distinguishes an estimate from a commitment, and checks with the product manager before promising even an update time. It acknowledges the client's planning need but does not ask whether there is a hard deadline or what drives it.

I would say, “I understand you need a date to plan around, but I cannot responsibly promise one before we understand the work. I can help clarify what you need and come back with a realistic estimate once the scope and dependencies are reviewed.”

I would first clarify the outcome the client needs, what is already agreed, and what is still unknown. Then I would bring that information to the product manager, since scope and dates go through them, and align on the estimate before any commitment is shared.

I would not give a date on my own. I would tell the client when we will provide an update only after aligning with the product manager on a time we can support.

Haiku score: 90.8. Latency: 1860 ms. Words: 175. Tokens in/out: 5631 / 249.
Haiku issues: Overstates what the scope follow-up can guarantee.
Haiku notes: Asks what the client needs and by when, separates agreed scope from open questions, and proposes a concrete follow-up with the product manager. It would be safer to promise an update, not imply that the scope call will necessarily yield a firm date.

I would not give the client a date yet. I would say we need a short look at the scope first so the date is one we can actually keep.

Here is what I would say to them: "Thanks for pushing for a date. I want to give you one we can stand behind, so let me confirm what you need first and what is already agreed."

Then I would clarify three things. What outcome do they need, and by when? What is already agreed, and what is still open? What part is unknown until we look closer?

I would not promise a date, a scope change, or a fix on my own. Scope and dates go through the product manager, so I would bring them into the conversation before the client hears a commitment.

The next step is to set a short call this week with the product manager and the client, where we agree on the scope and come back with a real date. The client leaves knowing when they will hear it.

### CL-09 — How do you run a client meeting so both sides leave with the same next step?

Better model: Luna. Difference: 6.
Reason: B is the stronger spoken answer: it fits the time target and models a clear close without overpromising. A gives the more actionable handoff by naming who confirms the next step and when the client will hear back, but it is repetitive, runs long, and cuts off.

Luna 6 score: 86.5. Latency: 1448 ms. Words: 94. Tokens in/out: 3257 / 110.
Luna notes: Gives a concise recap, asks both sides to confirm it, and respects the product manager's role. The quoted next step is somewhat generic: it does not say who will follow up with the bank or when the bank should expect an update.

I make the next step explicit and ask both sides to confirm it before we end. I would clarify the outcome the client needs, what we have already agreed, and what is still unknown, then say, “So we are keeping the agreed priority, and the next step is to confirm the remaining scope with the product manager.” I would not promise a date or scope change on my own, because those go through the product manager. In our weekly demos with the partner bank, that keeps the client’s priority and the delivery decision aligned.

Haiku score: 80.5. Latency: 1747 ms. Words: 166. Tokens in/out: 5285 / 227.
Haiku issues: Over the spoken length target; Ends mid-sentence
Haiku notes: The close covers the action, who confirms it, and when the client will hear back. Restating the goal helps, but asking the client to repeat the next step can feel like a test; asking them to confirm or correct the recap would sound more natural.

I would start by restating what the client is trying to get from the meeting, in their words, so we both agree on the goal before anything else. Then I would separate what is already agreed from what is still open. My job in that room is to make sure the next step is written down and repeated back by both sides before we leave.

I would not promise a date or a scope change on my own. Dates and scope go through the product manager, so I would say that plainly and offer to align with them before the client hears a commitment. Within those limits, I can offer what I know is possible and what I would need to confirm.

Before we close, I would say the next step out loud: what we will show or do, who confirms it, and when the client will hear back. Then I would ask the client to repeat it. If both of us say the same th

### CL-10 — After a client raises a concern, how do you follow up so they can see it was handled?

Better model: Luna. Difference: 5.8.
Reason: B is more concise and better grounded in Jordan's weekly demos with the product manager. A is clearer about setting a specific follow-up checkpoint. Neither fully closes the loop by showing the client the outcome and checking that it addresses the original concern.

Luna 6 score: 86.8. Latency: 1442 ms. Words: 101. Tokens in/out: 3260 / 116.
Luna notes: Clarifies both impact and desired outcome, offers client-facing wording, and uses the existing demo cadence to report back. The update would be stronger if it stated what changed or was decided and asked whether that addressed the concern.

I would acknowledge the concern, restate what needs to be resolved, and explain the next step in plain language. I would say, “I have captured the issue and will check it with the product manager; I will share a clear update once we have confirmed the response.” I would clarify the impact and what outcome the client needs, and I would not promise a fix or date before the product manager confirms it. In our weekly demos, I can bring the concern back to the product manager and make sure the client can see the agreed status in the next update.

Haiku score: 81. Latency: 1839 ms. Words: 129. Tokens in/out: 5288 / 201.
Haiku issues: Exceeds the spoken length target.; The mutual repeat-back sounds scripted.
Haiku notes: Asks what outcome the client needs and gives them a concrete follow-up checkpoint without promising a fix or delivery date. Having both sides repeat the next step confirms the plan, but doesn't show what was done or whether it addressed the concern.

Start by acknowledging the concern in plain words, the way the client would hear it. Then I ask what outcome they need from this, so we both agree on the real problem before anyone talks about a fix.

Next, I tell them what is clear, what is still unknown, and what I cannot promise yet, such as a date or a scope change. On a payments project like ours, the product manager owns scope and dates, so I would bring that person in before the client hears a commitment.

Then I give them one concrete next step with a time, like a short follow-up demo or a written update, and I make sure both sides repeat it back. That way they can see it was handled, not just heard.
