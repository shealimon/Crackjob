# Hiring manager experience adaptation (supplementary, not part of the 10)

Same question for four profiles. This checks that authority follows the profile, not a fixed year count.

## Early-career engineer (2 years)

Detected years: 2. Band: early. Source: resume_explicit. Owns the release priority: no.

- luna: status=ok words=151 unexpectedAuthority=none

I would protect the user need first, while treating the delivery date and available people as constraints to make visible early. I would compare the expected user impact of the work with the risk of reducing scope or moving the date, then raise a clear recommendation to the person who owns the product decision.

In my current work on the Ledgerly Payouts operations list, the user need is for bank operations staff to see when a retried payout request has already been paid. I implement that status with senior-engineer review, but the product manager and senior engineer decide what the release protects, and the product manager owns the dates. If the goal, timeline, and capacity conflict, I would explain what is feasible in my scope and the user impact of each trade-off, then get that decision confirmed rather than quietly compromising the workflow or promising a date I do not own.

- haiku: status=ok words=173 unexpectedAuthority=none

The one I protect is the one tied to the user's money being handled correctly, because a bank operator who retries a payout they already sent is the failure that costs us most. When the goal, the date, and the people can't all hold, I first ask the product manager which user need is ranked first, since that call is theirs and not mine.

On the Ledgerly payouts work, the already-paid status is what stops a retry from paying twice, so I would push to keep that piece intact and let other polish move. I don't set the release priority myself. The product manager and the senior engineer decide what the release protects, and I bring them the trade-off clearly.

If the date is the thing that gives, I would say so early, with the specific scope I would hold back, so the decision is made deliberately rather than discovered late. My own part is to implement that status well and flag any risk I see to the people who own the call.

## Mid-level engineer (5 years)

Detected years: 5. Band: mid. Source: resume_explicit. Owns the release priority: no.

- luna: status=ok words=135 unexpectedAuthority=none

I protect the core user need first, while treating the delivery expectation as a constraint to discuss rather than silently changing scope or quality.

I would clarify what users need most, what the delivery date depends on, and whether the available people can deliver that safely. Then I would bring the trade-off to the person who owns the product priority and date, with options such as narrowing scope, sequencing the work, or adjusting the timing.

On Ledgerly’s operations list, I own the workflow behavior bank operations staff need during a batch review, and I raise conflicts with new asks to the product manager. I can recommend what to protect within that workflow, but the product manager confirms the priority and date. I would make the decision visible early so delivery expectations match the agreed scope.

- haiku: status=ok words=196 unexpectedAuthority=none

When the goal, the date, and the people can't all be met, I protect the outcome the operations user needs first. For the list I work on, that means a batch review that people can actually finish. Our operations staff depend on that screen during a review, so a slow or confusing list costs them real time.

Then I decide by asking three things. What does the user need to finish the review? What can we defer without breaking that? And what would happen if we shipped the new ask first?

I don't set the roadmap, so I don't make that final call alone. The product manager ranks the user needs and owns the date. My part is to show the trade-off clearly: which list behavior the users depend on, and what the new request would cost them.

I bring that to the product manager early, with the specific behavior and the effect on the review. If we have to cut scope, I'd rather cut the feature that doesn't block the review than the list behavior that the review depends on. Then I make sure the product manager knows exactly what we gave up and why.

## Senior engineer (8 years)

Detected years: 8. Band: senior. Source: resume_explicit. Owns the release priority: no.

- luna: status=ok words=174 unexpectedAuthority=none

I would protect the product goal, as long as we can still deliver a safe, usable slice. I would not treat the delivery expectation as fixed if meeting it means weakening the user outcome, and I would not assume the available people can simply absorb more work.

I would make the trade-off explicit: clarify which user need matters most, what can be reduced or deferred, and what the consequences are for scope and timing. Then I would recommend a realistic option and take the product and delivery implications to the product manager, who confirms the scope and date.

That is how I approached a similar trade-off on Ledgerly Payouts. When a bank asked for bulk CSV upload close to the first release, the operations lead emphasized that staff needed a clear already-paid status on retries. I recommended deferring the upload so we could protect the outcome that prevented duplicate payouts. The product manager kept that status in the first release. I owned the payout request workflow, while the product manager owned the release decision.

- haiku: status=ok words=229 unexpectedAuthority=none

I protect the outcome the operations team relies on most, which is that a retry never pays the same person twice. When the product goal, the delivery date, and the people available cannot all be met, I first ask which one a user would notice if it broke. For Ledgerly Payouts that is the duplicate-payment guarantee, so I hold that line.

I decide by ranking the options against user harm, not against how loud the request is. A missing convenience is recoverable. A double payout is not. So I look at what each option risks for the bank's operations staff and for the businesses being paid.

In one demo the bank asked for a bulk CSV upload close to the first release. The operations lead said what they needed was a clear already-paid status when a request is retried. I recommended leaving the upload out of that release so the team could protect the retry behavior.

The product manager made the final call and kept the already-paid status in the first release. That is the right split. I bring the trade-off and the user evidence, and the product manager owns the scope and the date.

The result was that duplicate payouts from retries stopped after one-payout-per-request shipped. I own getting that behavior right until users can see it. The roadmap and the release date stay with the product manager.

## Product engineering manager who owns the release priority (14 years)

Detected years: 14. Band: staff. Source: resume_explicit. Owns the release priority: yes.

- luna: status=ok words=143 unexpectedAuthority=none

I protect the user outcome the release is meant to deliver, but I do not treat the date or the scope as fixed regardless of the people available. I would first identify what users must be able to do and what can safely wait, then ask engineering to assess the remaining work and delivery risk. If the full scope cannot be delivered with the available people, I would recommend cutting or deferring lower-priority scope; if that still puts the core outcome at risk, I would discuss moving the date with the product manager and the relevant stakeholders. I own the release priority with the product manager, while the date change depends on engineering’s assessment. In the first Ledgerly Payouts release, I kept the already-paid status and left out the bank’s requested bulk CSV upload, then told the operations lead in the same meeting.

- haiku: status=ok words=194 unexpectedAuthority=none

When the goal, the date, and the people can't all hold, I protect the user outcome the release is meant to deliver. On Ledgerly Payouts, that meant keeping the already-paid status accurate for the customer, even though the bank asked for a bulk CSV upload in the first release.

The way I decide is by asking what the user would be left unable to do if we shipped without each piece. For the status, the answer was that they could not tell whether their payout had gone through, which is a trust problem. For the bulk upload, the answer was that they could still do the task one at a time, so that could wait.

I don't make that call alone. The product manager owns the priority, and I make sure the trade-off is visible to them and to the operations lead. In that first release, I told the operations lead directly in the same meeting that the upload was out.

Before I agree to move a date, I check the remaining work with engineering. A date only moves once they have confirmed what is left, so I am not guessing at the schedule.
