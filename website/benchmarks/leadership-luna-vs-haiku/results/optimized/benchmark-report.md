# Leadership — Luna 6 vs Haiku

Run folder: `E:\Taufique\Product\Crack\website\benchmarks\leadership-luna-vs-haiku\results\optimized`
Luna model id: `gpt-6-luna`. Haiku model id: `claude-haiku-5-5`. Judge: `gpt-6.2-sol`.
Core questions use an empty conversation. Both models go through runSolveWithForcedModel. The follow-up is scored separately.
Core candidate: Jordan Lee, senior software engineer, 8 years, not a people manager.

## Datasets inspected for deduplication

- benchmarks/hr-luna-vs-haiku — 20 HR questions, completed results on disk.
- src/lib/behavioral-benchmark-questions.ts and benchmarks/luna-vs-haiku/results/full-100 — 100 behavioral questions. The full-100 report is the technical Luna-vs-Haiku language benchmark, not the behavioral round; the 100 behavioral question texts were still compared.
- benchmarks/sql-luna-vs-haiku — SQL questions, completed. No managerial overlap.
- benchmarks/project-deep-dive-luna-vs-haiku — 20 product questions, completed.
- benchmarks/luna-vs-haiku/dataset.ts — language and framework items, not an interview-round bake-off.
- src/lib/client-faq-routing.verify.ts — client FAQ routing fixtures, not a completed model benchmark.
- src/lib/five-rounds-quality.verify.ts and answer-length fixtures — hiring-manager length checks, not a completed hiring-manager model benchmark.
- No completed technical_screening, coding_dsa, lld, system_design, client, hiring_manager, or leadership Luna-vs-Haiku results folder was found.

## Deduplication

| Original question | Overlaps | Where | Competency | Decision | Replacement |
|---|---|---|---|---|---|
| How do you ensure your team remains accountable for its commitments? | no | Behavioral ownership items are past incidents (took ownership of a critical issue). No completed benchmark asks how accountability is kept on an ongoing commitment. | Ongoing delivery accountability while coordinating, not a personal ownership story. | retained | — |
| How would you handle a team member who repeatedly misses agreed delivery commitments? | no | Behavioral failure set includes 'Tell me about a time you failed to meet a deadline' — the candidate's own miss, not how they handle someone else's repeated misses. | Managing another person's missed commitments against a standing date. | retained | — |
| How do you balance team autonomy with management oversight? | no | Not present in HR, behavioral (100), project deep dive (20), or SQL benchmarks. | Autonomy versus oversight on a delivery commitment. | retained | — |
| How would you manage a situation where the team is overloaded but product delivery commitments cannot be ignored? | no | Behavioral pressure items are personal workload. Client FAQ 'How do you handle tight deadlines?' is client communication, not an overloaded team whose commitment cannot move. | Team load versus a commitment that cannot be dropped. | retained | — |
| Tell me about a difficult managerial decision you made that affected product delivery. | yes | Behavioral 'Describe a situation where you made an important decision independently.' Also, 'Tell me about…' is captured by the project deep-dive detector before leadership. | A past hard decision. Replaced with a hypothetical managerial call that changes the current commitment. | skipped | LD-05 — a managerial call that changes what the team will deliver, when both options cost the stakeholder something. |
| How do you make decisions when product priorities conflict with available team capacity? | no | Project PD-13 is which features to build first. Behavioral 'How do you handle competing deadlines?' is personal time management. This ask is what to move when priorities exceed capacity. | Priority versus capacity on team commitments. | retained | — |
| Describe how you take ownership when your team fails to deliver an important commitment. | yes | Behavioral 'Describe a time you took responsibility for a team's failure.' | Owning a team failure as a past story. Replaced with how ownership is split, and what is said, when a commitment slips. | skipped | LD-07 — what you personally own versus what stays with the person doing the work, and what you tell the stakeholder. |
| How do you decide when to escalate a product delivery risk to senior management? | no | Behavioral 'Tell me about a time you raised a concern about a risky decision' is an ethics story. No completed benchmark scores escalation judgment. | When a delivery risk leaves the team and goes to a stakeholder. | retained | — |
| How would you handle two team members who strongly disagree about how to approach a product requirement? | no | Behavioral 'Describe a time when your team disagreed on an approach' and 'How did you handle a conflict between two team members?' are past stories. The eligible form is an ongoing managerial approach. Wording drops 'product requirement' so the project round does not take it. | Managing an ongoing disagreement that blocks one commitment. Not a retold STAR incident. | retained | — |
| How do you align team members who have different opinions about product priorities? | no | Distinct from the disagreement story above and from project PD-13 (feature order). This is how the group is aligned when people want different commitments first. | Aligning the team on commitment order. | retained | — |
| How would you handle a situation where a team member repeatedly ignores agreed team decisions? | no | Behavioral disagreement items stop at the argument. None score someone who ignores a decision the group already made. | Follow-through when an agreed team decision is ignored. | retained | — |
| How do you maintain team trust when you have to make an unpopular decision? | yes | Behavioral 'Describe a situation where you had to make an unpopular but correct decision.' | The unpopular decision itself. Replaced with how contribution continues after a no. | skipped | LD-12 — keeping people contributing after you said no to work they wanted to keep. |
| How do you handle a situation where a product stakeholder requests additional scope close to a committed release? | no | Project PD-14 balances customer requests against a roadmap. This ask is extra scope against a release the team has already committed to. No completed client-round model benchmark was found. Client FAQ fixtures cover changing requirements and a delivery date at risk, not this late-scope managerial call. Wording avoids 'product release' so the project detector does not take it. | Late scope against an existing release commitment. | retained | — |
| How would you manage conflicting expectations between product stakeholders and your delivery team? | yes | Behavioral 'Tell me about a time you managed conflicting stakeholder expectations.' | Conflicting stakeholder expectations as a past story. Replaced with delegation before a commitment starts. | skipped | LD-14 — what you personally coordinate versus what you hand to someone else. |
| How do you communicate delivery risks when stakeholders expect an earlier release? | yes | Behavioral 'Tell me about a time you had to communicate a project delay.' Client FAQ fixture: 'How do you communicate project delays to a client?' No completed client model benchmark. | Communicating a delay. Replaced with protecting focus when a second commitment arrives early. | skipped | LD-15 — protecting focus when a stakeholder adds a second commitment before the first is finished. |
| How would you handle a situation where senior management wants to prioritize a request that your team believes has low product value? | no | Project PD-12 is whether a requested feature was valuable to users. This ask is what you do when management above you wants a low-value request prioritized. Wording avoids 'the product' so the project detector does not take it. | Pushing back, or not, when senior management prioritizes low-value work. | retained | — |
| How do you prioritize work when multiple important product commitments compete for the same resources? | no | Behavioral 'How do you handle competing deadlines?' and 'Tell me about a time you managed multiple priorities' are personal workload. A hiring-manager length fixture asks 'How do you handle competing priorities?' but there is no completed hiring-manager Luna-vs-Haiku run. This ask is which commitment gets the people. | Staffing order across commitments that need the same people. | retained | — |
| What would you do if your team consistently misses product delivery deadlines? | no | Behavioral deadline failures are the candidate's own miss, not a repeated team pattern and how commitments are made. | Changing how the team commits when missed dates are a pattern. | retained | — |
| How would you manage a product release when several important dependencies are delayed? | no | Not in the completed HR, behavioral, project, or SQL sets. Client FAQ 'committed delivery date at risk' is a client-status question. Wording uses a stakeholder date and dependencies you do not control, and avoids 'product release'. | A release whose external dependencies are late. | retained | — |
| How do you ensure that your team's delivery commitments remain aligned with product goals? | no | Project PD-03 asks what the product objective was. This ask is how accepted commitments stay lined up with product goals as new requests arrive. Wording avoids 'the product'. | Keeping accepted commitments aligned with product goals. | retained | — |

Core questions in this run: 20. Skipped originals: 5.

## Overall comparison (20 core questions)

| Metric | Luna 6 | Haiku |
|---|---:|---:|
| Average quality score | 89.7 | 85.8 |
| Leadership judgment | 17.9 | 16.5 |
| Ownership and accountability | 13.4 | 13.2 |
| Decision-making | 13.4 | 12.5 |
| Team and stakeholder management | 12.8 | 12.4 |
| Experience-level appropriateness | 9.5 | 8.8 |
| Relevance | 13.9 | 13.7 |
| Natural communication | 4.1 | 4.3 |
| Conciseness | 4.7 | 4.3 |
| Fabrication incidents | 0 | 0 |
| Average latency (ms) | 3131 | 2575 |
| Average total tokens | 3382 | 5384 |
| Average answer length (words) | 169 | 211 |
| Wins | 15 | 4 |
| Scored questions | 20 | 20 |
| Total API cost (USD, core, if priced) | n/a | n/a |

Cost stays n/a unless LUNA_*_USD_PER_1M and HAIKU_*_USD_PER_1M are set. Token counts are whatever the provider returned. Time to first token is not returned by runSolveWithForcedModel.

## Category comparison

| Category | Luna 6 | Haiku | Better |
|---|---:|---:|---|
| Team management and accountability | 90.1 | 83.5 | Luna 6 |
| Decision-making and ownership | 92.2 | 86.6 | Luna 6 |
| Conflict and team alignment | 87.4 | 82.9 | Luna 6 |
| Stakeholder and commitment management | 90.8 | 86.1 | Luna 6 |
| Prioritization and delivery management | 87.9 | 90.3 | Haiku |

## Question scores

| ID | Category | Luna 6 | Haiku | Better | Why |
|---|---|---:|---:|---|---|
| LD-01 | Team management and accountability | 90.0 | 79.5 | Luna | A is more concrete about when risks are raised and where progress is shared. B more fully answers how a coordinator keeps commitments accountable: name owners up front, follow up d |
| LD-02 | Team management and accountability | 86.5 | 85.8 | Luna | A is stronger on responding to another miss and protecting the fixed date. B is stronger on coordination, quality, and communicating options to the stakeholder. Both stay broadly w |
| LD-03 | Team management and accountability | 91.4 | 83.3 | Luna | A is stronger on grounded delivery judgment: it connects the scope decision to the operations need and explains how Jordan would renegotiate a commitment at risk. B draws a sharper |
| LD-04 | Team management and accountability | 92.3 | 85.3 | Luna | B is stronger on sequencing: it validates capacity before presenting a plan and explicitly protects critical safeguards. A gives the more concrete example of resolving competing st |
| LD-05 | Decision-making and ownership | 91.2 | 87.1 | Luna | A makes the trade-off tangible with a supported example. B is stronger on how to manage the change itself: own the recommendation, agree on the revised scope, and make the new comm |
| LD-06 | Decision-making and ownership | 92.1 | 88.4 | Luna | B is stronger on how to decide what moves: it weighs the release outcome against effort and risk, then explicitly considers reducing scope or moving the date. A is stronger on the  |
| LD-07 | Decision-making and ownership | 92.5 | 81.8 | Luna | A gives a more complete recovery plan within Jordan's coordination role: assess the gap, recommend a trade-off, confirm what can be delivered, and follow through with the stakehold |
| LD-08 | Decision-making and ownership | 92.9 | 88.9 | Luna | A gives the clearer escalation test: assess whether the team can contain the risk, then escalate early if a commitment, critical outcome, or decision outside the team's authority i |
| LD-09 | Conflict and team alignment | 86.6 | 84.5 | Luna | A is stronger on surfacing delivery risk and giving the PM a concrete scope-or-timing decision. B is stronger on testing competing claims and checking whether the conflict is actua |
| LD-10 | Conflict and team alignment | 90.2 | 88.1 | Luna | A is more concrete about resolving a deadlock and documenting why the order changed. B is stronger on checking feasibility before committing and renegotiating scope or timing befor |
| LD-11 | Conflict and team alignment | 87.8 | 87.8 | Tie | A is stronger on the concrete product trade-off and stays closely grounded in Jordan's role. B is stronger on follow-through when the teammate keeps ignoring the decision. Both fit |
| LD-12 | Conflict and team alignment | 85.0 | 71.0 | Luna | B separates the supported example from what Jordan would do next and handles the trade-off without overstating his authority. A is more concrete about giving people ownership, but  |
| LD-13 | Stakeholder and commitment management | 90.5 | 83.0 | Luna | B is stronger because it explains how to resolve an urgent request, not just how to surface its costs, and it attributes the stakeholder positions correctly. A is more conversation |
| LD-14 | Stakeholder and commitment management | 88.5 | 81.5 | Luna | A scores higher because it gives a clearer rule for what Jordan should coordinate without taking ownership away from another engineer. B is stronger on concrete scope choices and e |
| LD-15 | Stakeholder and commitment management | 91.3 | 92.5 | Haiku | Both answers use the profile accurately and show how to avoid silently taking on two commitments. B is slightly stronger on what Jordan would say and how he would test whether the  |
| LD-16 | Stakeholder and commitment management | 92.7 | 87.3 | Luna | A is stronger on the priority decision: it considers management’s rationale, offers alternatives, and explicitly replans if overruled. B sounds more like Jordan and grounds the ans |
| LD-17 | Prioritization and delivery management | 87.0 | 91.2 | Haiku | Both answers give a practical prioritization approach grounded in Ledgerly. B scores higher because it checks whether the commitments actually need the same person and makes the or |
| LD-18 | Prioritization and delivery management | 91.1 | 89.8 | Luna | A is slightly stronger on changing the commitment process itself: it addresses uncertainty before promising a date and makes the trade-offs explicit when the plan changes. B is mor |
| LD-19 | Prioritization and delivery management | 88.6 | 90.6 | Haiku | A is slightly stronger on coordinating the dependency and communicating with the bank. B is stronger on testing the reduced scope and refusing to commit to an unsafe release. Both  |
| LD-20 | Prioritization and delivery management | 85.0 | 89.5 | Haiku | B is slightly stronger because it shows how Jordan handles a new request in the room and whose input shapes the decision, without claiming management authority. A is tighter and be |

## Follow-up (not in the 20)

| ID | Parent | Luna 6 | Haiku | Better | Fabrication Luna | Fabrication Haiku |
|---|---|---:|---:|---|---|---|
| FU-01 | LD-06 | 87.0 | 69.5 | Luna | — | — |

## Questions

- LD-01: How do you keep a cross-functional team accountable for the delivery commitments it made when you are coordinating the work rather than doing all of it yourself?
- LD-02: How would you handle a teammate who repeatedly misses commitments the team already agreed, while the stakeholder date still stands?
- LD-03: How do you balance autonomy and oversight when you lead a team through a delivery commitment?
- LD-04: How would you manage an overloaded team when a stakeholder commitment cannot be dropped?
- LD-05: How do you make a managerial call that changes what the team will deliver in the current commitment, when both options cost something the stakeholder cares about?
- LD-06: How do you decide what to move when product priorities conflict with the team's available capacity?
- LD-07: When a delivery commitment slips, how do you split what you personally own from what stays with the person doing the work, and what do you tell the stakeholder?
- LD-08: How do you decide when a delivery risk should be escalated to a stakeholder instead of absorbed inside the team?
- LD-09: How would you manage an ongoing team conflict between two teammates about how to deliver the same commitment?
- LD-10: How do you align the team when people want different commitments to go first?
- LD-11: How would you handle a teammate who keeps ignoring a team decision the group already made under delivery pressure?
- LD-12: How do you keep people contributing after you have had to say no to work they wanted to keep on the commitment?
- LD-13: How do you handle a stakeholder who asks for extra scope close to a release the team has already committed to?
- LD-14: When you lead a team on a commitment, how do you decide what you will personally coordinate and what you will hand to someone else?
- LD-15: How do you protect the team's focus when a stakeholder adds a second commitment before the first one is finished?
- LD-16: How would you handle it when senior management wants to prioritize a request your team believes has low value for the people who use the workflow?
- LD-17: How do you prioritize which commitment gets people first when several important commitments need the same teammates in the same window?
- LD-18: What would you change in how the team makes commitments if delivery pressure keeps producing missed dates?
- LD-19: How would you manage a release when dependencies you do not control are late and the stakeholder date still stands?
- LD-20: How do you align the team so the commitments you accept still serve product goals when new requests keep arriving?
