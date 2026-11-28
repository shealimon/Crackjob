# Project deep dive — Luna 6 vs Haiku

Run folder: `E:\Taufique\Product\Crack\website\benchmarks\project-deep-dive-luna-vs-haiku\results\optimized`
Luna model id: `gpt-6-luna`. Haiku model id: `claude-haiku-5-5`. Judge: `gpt-6.2-sol`.
Core questions use an empty conversation. Both models receive the same production prompt. Follow-ups are scored separately.

## Datasets inspected for deduplication

- `benchmarks/hr-luna-vs-haiku` — 20 HR questions, completed.
- `src/lib/behavioral-benchmark-questions.ts` and `benchmark-results/behavioral` — 100 behavioral questions, completed.
- `benchmarks/sql-luna-vs-haiku` — SQL questions, completed. No product overlap.
- `benchmarks/luna-vs-haiku` — language and framework questions, completed. Not an interview-round benchmark.
- `tests/answer-quality/dataset.ts` — routing suite, not a completed model bake-off. Noted where a question was similar.
- No completed `technical_screening` or `leadership` Luna-vs-Haiku results folder was found.

## Deduplication

| Original question | Overlaps | Where | Decision | Replacement |
|---|---|---|---|---|
| Walk me through the product you worked on. What problem does it solve? | yes | hr_screening HR-04 (Can you explain your current project?) and the client routing set (walk me through your current project). Same ask: narrate the current project. | skipped | PD-01 — customer job and the pain before the product existed. |
| Who are the primary users of this product, and what are their main needs? | no | Not in HR, SQL, behavioral (100), or the technical Luna-vs-Haiku set. | retained | — |
| What was the main objective behind building this product? | no | HR motivation questions are about joining a company, not why this product was built. | retained | — |
| What made this product different from existing alternatives in the market? | no | HR-13 asks what makes the candidate different, not the product. | retained | — |
| What was your specific contribution to this product? | yes | hr_screening HR-05 (key technical contributions); behavioral achievements (significant impact, meaningful contribution). | skipped | PD-05 — which user-facing workflows the candidate shaped versus left to others. |
| Which product areas or features were you directly responsible for? | no | HR-03 is current job responsibilities, not product areas. Retained. | retained | — |
| What was the most important product decision you contributed to? | no | Behavioral decision stories are generic STAR (incomplete information, independent decision), not a product decision. Retained as product value. | retained | — |
| How did your work contribute to the overall success of the product? | yes | HR-15 biggest achievement; behavioral impact and achievement items (project impact, measurable difference, meaningful contribution). | skipped | PD-08 — which product outcome depended on the area the candidate owned. |
| How were product requirements gathered and validated? | no | Behavioral has one incident of clarifying ambiguous requirements, not the product requirements process. Retained. | retained | — |
| How did you understand the actual problems users were facing? | no | No completed benchmark asks how the candidate learned user problems. | retained | — |
| Tell me about a product requirement that changed after receiving customer feedback. | yes | Behavioral adaptability (requirements changed unexpectedly) and customer-feedback stories (negative feedback, improved customer experience). | skipped | PD-11 — how a written requirement was checked against a real user problem. |
| How did you decide whether a requested feature was actually valuable to users? | no | Behavioral 'used data to make a decision' is generic. This ask is user value of a feature. Retained. | retained | — |
| How did you decide which product features should be developed first? | no | Behavioral time-management ('multiple priorities') is personal workload, not feature order. Product prioritization is in scope. Retained. | retained | — |
| How did you balance customer requests against the product roadmap? | no | Behavioral stakeholder-conflict stories and the client routing set ('prioritize multiple client requests') are delivery communication, not this product's roadmap. No completed client-round model benchmark was found. Retained. | retained | — |
| Tell me about a feature that was deprioritized and why. | no | Behavioral 'say no because of other priorities' is a personal capacity story. This ask is a product feature left out. Retained. | retained | — |
| How did you decide what should be included in the initial product release versus a later release? | no | Not present in completed HR, SQL, or behavioral benchmarks. | retained | — |
| How did you measure whether a product feature was successful? | no | Not present as a feature-success question in completed benchmarks. | retained | — |
| What was the biggest product improvement you contributed to, and what impact did it have? | yes | HR-15; behavioral proudest achievement, significant impact, and measurable contribution. | skipped | PD-18 — what users did differently after a shipped feature, and the evidence. |
| Tell me about a product feature that did not perform as expected. What did you learn? | yes | Behavioral failure set (project did not go as planned, failure that taught a lesson, biggest professional failure). | skipped | PD-19 — a user assumption that was wrong and how the product changed. |
| If you were given another opportunity to improve this product, what would you change and why? | no | Answer-quality has a technical rebuild question; that file is a routing suite, not a completed Luna-vs-Haiku round. Hiring-manager wording is about the target company. Retained. | retained | — |

Core questions in this run: 20. Skipped originals: 6.

## Overall comparison (20 core questions)

| Metric | Luna 6 | Haiku |
|---|---:|---:|
| Average quality score | 88.6 | 86.2 |
| Product understanding | 18.2 | 18.2 |
| Personal contribution | 12.6 | 12.2 |
| Customer understanding | 13.4 | 12.5 |
| Product decision-making | 12.9 | 12.6 |
| Business impact | 8.1 | 9.2 |
| Relevance | 14.4 | 13.6 |
| Natural communication | 4.4 | 4.1 |
| Conciseness | 4.7 | 3.8 |
| Fabrication incidents | 0 | 0 |
| Average latency (ms) | 1681 | 2107 |
| Average total tokens | 3438 | 5486 |
| Average answer length (words) | 124 | 185 |
| Wins | 12 | 7 |
| Scored questions | 20 | 20 |
| Total API cost (USD, core, if priced) | n/a | n/a |

Cost stays n/a unless LUNA_*_USD_PER_1M and HAIKU_*_USD_PER_1M are set. Token counts are whatever the provider returned.

## Category comparison

| Category | Luna 6 | Haiku | Better |
|---|---:|---:|---|
| Product understanding and vision | 87.2 | 84.2 | Luna 6 |
| Product contribution and ownership | 88.4 | 85.8 | Luna 6 |
| Product requirements and customer needs | 89.6 | 87.2 | Luna 6 |
| Product prioritization and roadmap | 88.2 | 91.5 | Haiku |
| Product outcomes and business impact | 89.8 | 82.3 | Luna 6 |

## Question scores

| ID | Category | Luna 6 | Haiku | Better | Why |
|---|---|---:|---:|---|---|
| PD-01 | Product understanding and vision | 82.0 | 77.0 | Luna | B is stronger on the question asked: it leads with the customer job and explains what made the old workflow painful. A is stronger on individual ownership and more explicit about r |
| PD-02 | Product understanding and vision | 89.4 | 84.1 | Luna | A is stronger for this question because it connects the primary users’ needs to what they can actually see and do in the product. B provides stronger evidence for the review-list i |
| PD-03 | Product understanding and vision | 85.3 | 90.1 | Haiku | B is the tighter spoken answer to the exact question. A offers stronger evidence for why the team prioritized the already-paid status and gives a supported performance result, but  |
| PD-04 | Product understanding and vision | 91.9 | 85.6 | Luna | B is stronger for this question because it connects the differentiator to a concrete customer-backed product choice and makes the candidate's ownership explicit. A provides stronge |
| PD-05 | Product contribution and ownership | 83.3 | 83.3 | Tie | A gives the cleaner ownership split and names the already-paid status that users see. B adds useful evidence about collaboration, prioritization, and list performance, but is less  |
| PD-06 | Product contribution and ownership | 84.5 | 82.5 | Luna | Both answers fit the spoken length target, accurately cover all three owned areas, and avoid invented business metrics. A is stronger at explaining why the list improvement mattere |
| PD-07 | Product contribution and ownership | 96.6 | 87.8 | Luna | B is stronger because it names both parts of the decision immediately and makes Jordan's specific contribution clear. A gives useful detail on reconciliation and makes the value of |
| PD-08 | Product contribution and ownership | 89.2 | 89.5 | Haiku | Both answers report the two supported outcomes without inventing business metrics. A better explains why duplicate prevention came first. B is more direct about the outcomes and mo |
| PD-09 | Product requirements and customer needs | 87.9 | 87.0 | Luna | A is stronger on the question asked: it gives a focused account of gathering requirements and using feedback to decide what to ship, with fewer unsupported claims. B adds useful, a |
| PD-10 | Product requirements and customer needs | 87.4 | 85.9 | Luna | B gives the more focused, grounded answer to how the candidate learned what users needed. A is stronger on personal ownership and measured outcomes, but adds an unsupported discove |
| PD-11 | Product requirements and customer needs | 91.0 | 90.3 | Luna | B is more precise about who did what and answers the validation question with less repetition. A closes the loop with a supported outcome, but adds an unverified personal action an |
| PD-12 | Product requirements and customer needs | 92.2 | 85.7 | Luna | A is more focused on the question and more careful about attribution. B gives stronger outcome evidence with the p95 figures, but its unsupported discovery details and individual o |
| PD-13 | Product prioritization and roadmap | 92.6 | 92.7 | Haiku | A makes the roadmap trade-offs more explicit, especially why reconciliation followed payout safety and batch-review usability. B fits the spoken target and describes the requiremen |
| PD-14 | Product prioritization and roadmap | 82.8 | 88.3 | Haiku | Both answers identify the central trade-off: address the risk of paying someone twice before adding new ways to initiate payouts. A gives a fuller account of the first-release prio |
| PD-15 | Product prioritization and roadmap | 85.5 | 89.3 | Haiku | B is stronger on customer feedback and the reason for the trade-off: it contrasts the requested upload path with the operations lead's need to know whether a retry had already paid |
| PD-16 | Product prioritization and roadmap | 92.0 | 95.7 | Haiku | B is stronger on the decision process and the candidate's specific ownership. A is tighter and fits the spoken target while still explaining the key customer-driven trade-off. Both |
| PD-17 | Product outcomes and business impact | 91.3 | 94.0 | Haiku | Both answers use the same supported evidence: duplicate payouts from retries stopped, and operations-list latency fell from about 1.8 seconds to about 400 milliseconds at p95. A is |
| PD-18 | Product outcomes and business impact | 92.2 | 82.4 | Luna | B is more explicit about what ops staff could do differently. A is stronger overall because it also establishes Jordan's ownership and explains why the team prioritized the already |
| PD-19 | Product outcomes and business impact | 89.5 | 76.3 | Luna | Answer A better answers the question by making the documented user feedback central: the requested upload path was less important than knowing whether a payout had already gone out |
| PD-20 | Product outcomes and business impact | 86.3 | 76.5 | Luna | B is stronger because it answers what to change and why without treating a proposed improvement as evidence of an existing gap. A offers a more concrete interface change and draws  |

## Follow-ups (not in the 20)

| ID | Parent | Luna 6 | Haiku | Better | Fabrication Luna | Fabrication Haiku |
|---|---|---:|---:|---|---|---|
| FU-01 | PD-13 | 79.4 | 94.4 | Haiku | — | — |
| FU-02 | PD-07 | 81.8 | 71.8 | Luna | — | — |
| FU-03 | PD-02 | 86.3 | 76.0 | Luna | — | — |

## Questions

- PD-01: What customer job was this product built to take over, and what was painful about doing that job before the product existed?
- PD-02: Who are the primary users of this product, and what are their main needs?
- PD-03: What was the main objective behind building this product?
- PD-04: What made this product different from existing alternatives in the market?
- PD-05: Which user-facing workflows in this product did you personally shape, and which workflows did you leave with other people?
- PD-06: Which product areas or features were you directly responsible for?
- PD-07: What was the most important product decision you contributed to?
- PD-08: Which product outcome depended on the area you owned, and what would have been worse for users if that area had not shipped?
- PD-09: How were product requirements gathered and validated?
- PD-10: How did you understand the actual problems users were facing?
- PD-11: How did you check that a written requirement described a real user problem rather than a guessed solution?
- PD-12: How did you decide whether a requested feature was actually valuable to users?
- PD-13: How did you decide which product features should be developed first?
- PD-14: How did you balance customer requests against the product roadmap?
- PD-15: Tell me about a feature that was deprioritized and why.
- PD-16: How did you decide what should be included in the initial product release versus a later release?
- PD-17: How did you measure whether a product feature was successful?
- PD-18: After a feature shipped in this product, what did users do differently, and how did you know that change mattered?
- PD-19: Which assumption about users turned out to be wrong once the product was in their hands, and how did that change the product?
- PD-20: If you were given another opportunity to improve this product, what would you change and why?
