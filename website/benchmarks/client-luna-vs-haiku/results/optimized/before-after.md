# Client round — before vs after (Luna 6)

Same 10 questions, same synthetic profile (Jordan Lee, senior engineer, 8 years, joins partner-bank demos with the product manager, does not own the account), same judge (`gpt-6.2-sol`), same production entry point (`runSolveWithForcedModel`).

The baseline already attached the resume. Before this benchmark the client round did not receive it. Both runs below include the profile, so the score change is the prompt change.

| Metric | Before optimization | After optimization |
|---|---:|---:|
| Average quality score | 86.4 | 90.5 |
| Relevance | 17.8 | 18.6 |
| Client communication | 12.8 | 13.3 |
| Requirement clarification | 11.5 | 12.8 |
| Expectation management | 13.9 | 14.2 |
| Practical judgment | 12.4 | 12.9 |
| Experience fit | 9.4 | 9.9 |
| Fabrication flags | 0 | 0 |
| Average answer length (words) | 116 | 115 |
| Average latency (ms) | 2091 | 1610 |
| Average total tokens | 3287 | 3409 |

Haiku on the same optimized prompt: average 84.3 (baseline 81.4), still behind Luna 6. Haiku won one question after the prompt change (CL-05, 93.8 vs 92.0). Luna 6 won the other nine.

Latency fell (2091 ms to 1610 ms). Average tokens rose slightly (3287 to 3409) because the client block is longer. Answer length stayed about the same. No fabrication flags on either run.

The prompt change that moved the scores: the answer now says what the client would hear, uses a past client moment only when it is the same situation, and takes authority from the title and the duties rather than from years alone.
