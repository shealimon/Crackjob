# Project deep dive — before vs after (Luna 6)

Same 20 questions, same synthetic profile, same judge (`gpt-6.2-sol`), same production pipeline.
Baseline scores below are the corrected run: four Haiku answers that denied revenue, adoption, and NPS were not counted as fabrications.

| Metric | Before optimization | After optimization |
|---|---:|---:|
| Average quality score | 86.7 | 88.6 |
| Product understanding | 18.1 | 18.2 |
| Personal contribution | 11.2 | 12.6 |
| Customer understanding | 13.1 | 13.4 |
| Product decision-making | 12.6 | 12.9 |
| Business impact | 8.4 | 8.1 |
| Relevance | 14.3 | 14.4 |
| Context (follow-up average, 3 questions) | 80.0 | 82.5 |
| Fabrication incidents | 0 | 0 |
| Average answer length (words) | 142 | 124 |
| Average latency (ms) | 2001 | 1681 |

Category totals for Luna 6:

| Category | Before | After |
|---|---:|---:|
| Product understanding and vision | 77.0 | 87.2 |
| Product contribution and ownership | 88.7 | 88.4 |
| Product requirements and customer needs | 90.8 | 89.6 |
| Product prioritization and roadmap | 90.5 | 88.2 |
| Product outcomes and business impact | 86.3 | 89.8 |

Haiku on the same optimized prompt: average 86.2 (baseline 83.6), still behind Luna 6. Haiku won the prioritization category after the prompt change (91.5 vs 88.2) and one follow-up. Luna 6 stayed ahead on vision, contribution, requirements, and outcomes, with shorter answers and lower latency.

Regressions to report, not hide: the business-impact criterion dipped 8.4 to 8.1, and the prioritization and requirements category totals dipped by about two points. The vision category rose by 10 points, and "what would you change" now says there is no written next plan.
