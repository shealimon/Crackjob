# Leadership — before vs after (Luna 6)

Same 20 questions, same synthetic profile (Jordan Lee, senior engineer, 8 years, not a people manager), same judge (`gpt-6.2-sol`), same production entry point (`runSolveWithForcedModel`).

Baseline LD-02 was re-scored once. The first pass treated "escalate to the engineering manager" as Jordan claiming that title. The corrected detector only flags the title when the answer claims it. The re-score moved LD-02 from Luna 90.9 / Haiku 76.3 to Luna 89.1 / Haiku 89.3. The before column uses that corrected baseline. Fabrications on the corrected baseline are 0 and 0.

| Metric | Before optimization | After optimization |
|---|---:|---:|
| Average quality score | 86.0 | 89.7 |
| Leadership judgment | 17.1 | 17.9 |
| Ownership and accountability | 12.8 | 13.4 |
| Decision-making | 12.8 | 13.4 |
| Team and stakeholder management | 12.0 | 12.8 |
| Experience-level appropriateness | 9.3 | 9.5 |
| Fabrication incidents | 0 | 0 |
| Average answer length (words) | 179 | 169 |
| Average latency (ms) | 3065 | 3131 |

Category totals for Luna 6:

| Category | Before | After |
|---|---:|---:|
| Team management and accountability | 87.6 | 90.1 |
| Decision-making and ownership | 86.9 | 92.2 |
| Conflict and team alignment | 83.6 | 87.4 |
| Stakeholder and commitment management | 84.9 | 90.8 |
| Prioritization and delivery management | 87.3 | 87.9 |

Haiku on the same optimized prompt: average 85.8 (corrected baseline 83.8), still behind Luna 6. Haiku won the prioritization category after the prompt change (90.3 vs 87.9) and four questions (LD-15, LD-17, LD-19, LD-20). LD-11 was a tie. Luna 6 stayed ahead on team management, decisions, conflict, and stakeholders.

Latency rose slightly (3065 ms to 3131 ms) and average tokens rose (3215 to 3382). Answer length fell by about 10 words. No fabrication flags on either run after the detector correction.

The prompt change that moved the scores: hypothetical questions now ask for the approach in this role, and a past story is used only when it is the same situation. The experience band and the job title decide how much authority the answer may claim.
