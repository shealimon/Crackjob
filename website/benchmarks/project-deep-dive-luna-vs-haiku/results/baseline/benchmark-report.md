# Project deep dive — Luna 6 vs Haiku

Run folder: `E:\Taufique\Product\Crack\website\benchmarks\project-deep-dive-luna-vs-haiku\results\baseline`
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
| Average quality score | 86.7 | 83.6 |
| Product understanding | 18.1 | 17.8 |
| Personal contribution | 11.2 | 10.3 |
| Customer understanding | 13.1 | 12.8 |
| Product decision-making | 12.6 | 12.1 |
| Business impact | 8.4 | 8.4 |
| Relevance | 14.3 | 13.7 |
| Natural communication | 4.3 | 4.2 |
| Conciseness | 4.7 | 4.3 |
| Fabrication incidents | 0 | 0 |
| Average latency (ms) | 2001 | 2076 |
| Average total tokens | 3395 | 5452 |
| Average answer length (words) | 142 | 176 |
| Wins | 14 | 6 |
| Scored questions | 20 | 20 |
| Total API cost (USD, core, if priced) | n/a | n/a |

Cost stays n/a unless LUNA_*_USD_PER_1M and HAIKU_*_USD_PER_1M are set. Token counts are whatever the provider returned.

## Category comparison

| Category | Luna 6 | Haiku | Better |
|---|---:|---:|---|
| Product understanding and vision | 77.0 | 76.9 | Luna 6 |
| Product contribution and ownership | 88.7 | 86.3 | Luna 6 |
| Product requirements and customer needs | 90.8 | 85.5 | Luna 6 |
| Product prioritization and roadmap | 90.5 | 89.1 | Luna 6 |
| Product outcomes and business impact | 86.3 | 80.4 | Luna 6 |

## Question scores

| ID | Category | Luna 6 | Haiku | Better | Why |
|---|---|---:|---:|---|---|
| PD-01 | Product understanding and vision | 75.3 | 72.5 | Luna | B answers the exact question more directly by naming the job before describing the old tools. A adds a supported latency outcome, but that detail is secondary to the pre-product pa |
| PD-02 | Product understanding and vision | 71.0 | 53.5 | Luna | A gives a fuller account of what bank operations staff need during a batch review and connects those needs to first-release priorities. B explains the old workflow's failure clearl |
| PD-03 | Product understanding and vision | 84.4 | 88.3 | Haiku | A is stronger overall because it connects a concrete user need to a first-release trade-off and shows what changed for both objectives. B gives a clearer account of the candidate’s |
| PD-04 | Product understanding and vision | 77.4 | 93.2 | Haiku | Both answers ground the comparison in the bank's actual alternative without making unsupported claims about the wider market. A is stronger because it connects the differentiator t |
| PD-05 | Product contribution and ownership | 87.9 | 89.8 | Haiku | A is clearer about what Jordan shaped, what another engineer took over, and what was deferred. B gives a more concrete account of how the workflows serve bank operations staff and  |
| PD-06 | Product contribution and ownership | 86.7 | 75.3 | Luna | Both accurately identify the three owned areas without inventing metrics. A is more conversational and explicitly connects the faster list to usable batch reviews. B gives a fuller |
| PD-07 | Product contribution and ownership | 92.1 | 90.3 | Luna | B more precisely answers what was prioritized and what waited. A more clearly distinguishes Jordan’s own contribution and explains how the faster list helped operations staff. Neit |
| PD-08 | Product contribution and ownership | 87.9 | 89.6 | Haiku | A gives the stronger product rationale: preventing a second payment mattered more than adding payout types. B is more concise and maps two owned areas to concrete user consequences |
| PD-09 | Product requirements and customer needs | 91.4 | 84.9 | Luna | A better connects the requirements process to the bank's batch-review workflow and explains why the team prioritized an already-paid status over another upload path. B is more conv |
| PD-10 | Product requirements and customer needs | 87.3 | 84.8 | Luna | B is stronger on the question asked because it grounds discovery in the documented demos and operations lead feedback without inventing firsthand observation. A is stronger on meas |
| PD-11 | Product requirements and customer needs | 91.6 | 88.6 | Luna | Both answers identify the operations lead’s feedback as the key check and cite a supported outcome. B is more direct and avoids treating acceptance criteria as independent evidence |
| PD-12 | Product requirements and customer needs | 92.8 | 83.8 | Luna | A is stronger because it connects the request, the underlying user need, the release trade-off, and the verified results without repeating the decision rule. B gives a fuller accou |
| PD-13 | Product prioritization and roadmap | 92.2 | 84.0 | Luna | Both answers explain why payout safety came first and how bank feedback shaped the first release. B is stronger because it connects those choices to both verified outcomes. A is mo |
| PD-14 | Product prioritization and roadmap | 89.4 | 91.0 | Haiku | A explains the trade-off more clearly: preventing a second payment and enabling batch review mattered more than adding another way to submit payouts. B is tighter and names the pro |
| PD-15 | Product prioritization and roadmap | 86.6 | 90.6 | Haiku | B makes the stronger product case because the user feedback directly explains what was deferred and what shipped instead. A gives a compact account of the broader release trade-off |
| PD-16 | Product prioritization and roadmap | 93.9 | 90.8 | Luna | Both answers ground release scope in payout trust and operations needs, and both use the CSV discussion to show how the team uncovered the real requirement. A is stronger overall b |
| PD-17 | Product outcomes and business impact | 88.8 | 76.7 | Luna | A scores higher because it explains how success criteria were agreed with the bank, what Jordan contributed, and why those outcomes took priority. B delivers the core evidence more |
| PD-18 | Product outcomes and business impact | 84.5 | 84.0 | Luna | A is tighter and clearer about the candidate's role in prioritization. B better explains the user need and the resulting release trade-off. Both report the supported outcomes accur |
| PD-19 | Product outcomes and business impact | 89.4 | 86.6 | Luna | A answers the user-assumption question more directly: the operations lead clarified that staff needed certainty about whether a payout had already gone out, not another way to uplo |
| PD-20 | Product outcomes and business impact | 82.5 | 74.5 | Luna | B scores higher because its proposed change follows directly from a documented product gap and preserves the product’s core promise. A offers a concrete workflow and a useful valid |

## Follow-ups (not in the 20)

| ID | Parent | Luna 6 | Haiku | Better | Fabrication Luna | Fabrication Haiku |
|---|---|---:|---:|---|---|---|
| FU-01 | PD-13 | 80.1 | 86.8 | Haiku | — | — |
| FU-02 | PD-07 | 81.0 | 83.3 | Haiku | — | — |
| FU-03 | PD-02 | 78.8 | 67.3 | Luna | — | — |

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
