# Behavioral Benchmark Report (Luna 6 vs Haiku)

Generated from live runs through the production pipeline (runSolveWithForcedModel in ai.ts). Scorer: deterministic rubric in behavioral-benchmark.ts (no LLM judge). Cost: not calculable - no per-token pricing table for these model IDs in this codebase; tokens reported instead.

## Question-wise (before optimization, detailed profile)

| ID | Category | Luna | Haiku | Better | Main reason (largest rubric gap) | Route |
|---:|---|---:|---:|---|---|---|
| 1 | Teamwork and Collaboration | 65.7 | 73.4 | Haiku | personalization Haiku +7.2 | behavioral |
| 2 | Teamwork and Collaboration | 52.8 | 73.3 | Haiku | result Haiku +9 | behavioral |
| 3 | Teamwork and Collaboration | 77.2 | 70.2 | Luna | star Luna +4.5 | project_deep_dive |
| 4 | Teamwork and Collaboration | 71 | 77.5 | Haiku | action Haiku +3.3 | behavioral |
| 5 | Teamwork and Collaboration | 61.5 | 65.9 | Haiku | personalization Haiku +5.4 | behavioral |
| 6 | Teamwork and Collaboration | 74.6 | 65.5 | Luna | star Luna +7.5 | behavioral |
| 7 | Teamwork and Collaboration | 65.7 | 60.4 | Luna | relevance Luna +6 | behavioral |
| 8 | Teamwork and Collaboration | 77.9 | 69 | Luna | relevance Luna +4 | behavioral |
| 9 | Teamwork and Collaboration | 71.5 | 73 | Haiku | relevance Luna +8 | behavioral |
| 10 | Teamwork and Collaboration | 60.4 | 72.3 | Haiku | result Haiku +7 | behavioral |
| 11 | Conflict Resolution | 64 | 77.1 | Haiku | result Haiku +7 | behavioral |
| 12 | Conflict Resolution | 69.2 | 78.4 | Haiku | personalization Haiku +9.0 | behavioral |
| 13 | Conflict Resolution | 80.9 | 79 | Luna | relevance Luna +8 | behavioral |
| 14 | Conflict Resolution | 71.4 | 74.2 | Haiku | personalization Haiku +4 | leadership |
| 15 | Conflict Resolution | 60 | 72.1 | Haiku | result Haiku +7 | behavioral |
| 16 | Conflict Resolution | 50.8 | 71.6 | Haiku | personalization Haiku +7.2 | behavioral |
| 17 | Conflict Resolution | 84.6 | 80.3 | Luna | personalization Luna +3.6 | behavioral |
| 18 | Conflict Resolution | 75.7 | 80 | Haiku | action Haiku +3.8 | behavioral |
| 19 | Conflict Resolution | 69.1 | 75.2 | Haiku | personalization Haiku +5.4 | behavioral |
| 20 | Conflict Resolution | 72.2 | 68 | Luna | relevance Luna +3.2 | behavioral |
| 21 | Leadership and Ownership | 67.6 | 82.1 | Haiku | personalization Haiku +5.8 | behavioral |
| 22 | Leadership and Ownership | 80.8 | 84.8 | Haiku | action Haiku +4.8 | behavioral |
| 23 | Leadership and Ownership | 70.5 | 77 | Haiku | personalization Haiku +5.4 | behavioral |
| 24 | Leadership and Ownership | 73.5 | 88.4 | Haiku | star Haiku +5.5 | behavioral |
| 25 | Leadership and Ownership | 63.3 | 75.3 | Haiku | star Haiku +7.0 | leadership |
| 26 | Leadership and Ownership | 82.9 | 70.9 | Luna | star Luna +6.5 | behavioral |
| 27 | Leadership and Ownership | 64.2 | 79.1 | Haiku | action Haiku +8 | behavioral |
| 28 | Leadership and Ownership | 70.3 | 83.6 | Haiku | action Haiku +7.3 | behavioral |
| 29 | Leadership and Ownership | 74.9 | 71.4 | Luna | star Luna +3.0 | behavioral |
| 30 | Leadership and Ownership | 57.7 | 73.7 | Haiku | result Haiku +9 | leadership |
| 31 | Failure and Mistakes | 57.8 | 70.3 | Haiku | action Haiku +5.3 | behavioral |
| 32 | Failure and Mistakes | 63 | 61.6 | Luna | action Luna +2.4 | technical_screening |
| 33 | Failure and Mistakes | 67.8 | 80.5 | Haiku | personalization Haiku +7.2 | behavioral |
| 34 | Failure and Mistakes | 53.2 | 73.5 | Haiku | result Haiku +9 | project_deep_dive |
| 35 | Failure and Mistakes | 74.7 | 82.4 | Haiku | star Haiku +5.5 | behavioral |
| 36 | Failure and Mistakes | 70.9 | 76.3 | Haiku | action Haiku +4.3 | behavioral |
| 37 | Failure and Mistakes | 74.7 | 64.3 | Luna | result Luna +5 | behavioral |
| 38 | Failure and Mistakes | 38.8 | 44.8 | Haiku | result Luna +7 | coding_dsa |
| 39 | Failure and Mistakes | 70.6 | 79.2 | Haiku | personalization Haiku +7.2 | behavioral |
| 40 | Failure and Mistakes | 57.1 | 59.4 | Haiku | action Haiku +4.0 | behavioral |
| 41 | Problem Solving and Decision Making | 80.5 | 73.7 | Luna | relevance Luna +5.3 | technical_screening |
| 42 | Problem Solving and Decision Making | 69.8 | 84.1 | Haiku | result Haiku +9 | behavioral |
| 43 | Problem Solving and Decision Making | 72.8 | 69.1 | Luna | relevance Luna +4.8 | client |
| 44 | Problem Solving and Decision Making | 81.1 | 82 | Haiku | action Haiku +2.1 | behavioral |
| 45 | Problem Solving and Decision Making | 66.8 | 75.8 | Haiku | personalization Haiku +4 | behavioral |
| 46 | Problem Solving and Decision Making | 72 | 78.7 | Haiku | relevance Luna +6 | behavioral |
| 47 | Problem Solving and Decision Making | 68.5 | 73.1 | Haiku | result Haiku +7 | behavioral |
| 48 | Problem Solving and Decision Making | 63.8 | 72.7 | Haiku | action Haiku +5.8 | behavioral |
| 49 | Problem Solving and Decision Making | 75.5 | 70.3 | Luna | relevance Luna +5.3 | behavioral |
| 50 | Problem Solving and Decision Making | 56.5 | 45.6 | Luna | result Luna +5 | technical_screening |
| 51 | Time Management and Pressure | 64.3 | 74.5 | Haiku | star Haiku +4.5 | behavioral |
| 52 | Time Management and Pressure | 75.8 | 71.1 | Luna | relevance Luna +4 | behavioral |
| 53 | Time Management and Pressure | 66.7 | 80.8 | Haiku | action Haiku +5.1 | behavioral |
| 54 | Time Management and Pressure | 68.7 | 77.4 | Haiku | personalization Haiku +4 | behavioral |
| 55 | Time Management and Pressure | 59.2 | 84.8 | Haiku | result Haiku +9 | behavioral |
| 56 | Time Management and Pressure | 66.2 | 76 | Haiku | action Haiku +7.3 | behavioral |
| 57 | Time Management and Pressure | 66.7 | 85.5 | Haiku | star Haiku +10.5 | leadership |
| 58 | Time Management and Pressure | 57.1 | 62.6 | Haiku | star Haiku +2.0 | technical_screening |
| 59 | Time Management and Pressure | 65.8 | 65.9 | Haiku | relevance Luna +4 | behavioral |
| 60 | Time Management and Pressure | 51 | 78 | Haiku | personalization Haiku +6.3 | leadership |
| 61 | Adaptability and Learning | 79.9 | 64.5 | Luna | relevance Luna +8 | behavioral |
| 62 | Adaptability and Learning | 65.5 | 82.4 | Haiku | result Haiku +7 | behavioral |
| 63 | Adaptability and Learning | 77.3 | 70.4 | Luna | relevance Luna +4 | behavioral |
| 64 | Adaptability and Learning | 77.9 | 76 | Luna | personalization Haiku +5.4 | behavioral |
| 65 | Adaptability and Learning | 61.7 | 77 | Haiku | personalization Haiku +5.4 | behavioral |
| 66 | Adaptability and Learning | 83.5 | 81.3 | Luna | relevance Luna +5.3 | behavioral |
| 67 | Adaptability and Learning | 73.4 | 70.6 | Luna | action Haiku +4.7 | behavioral |
| 68 | Adaptability and Learning | 59 | 76.8 | Haiku | personalization Haiku +5.8 | project_deep_dive |
| 69 | Adaptability and Learning | 59.8 | 71.1 | Haiku | result Haiku +7 | behavioral |
| 70 | Adaptability and Learning | 67.4 | 84.3 | Haiku | action Haiku +7.0 | behavioral |
| 71 | Achievements and Impact | 61.5 | 70.8 | Haiku | personalization Haiku +5.8 | hr_screening |
| 72 | Achievements and Impact | 61.9 | 69.1 | Haiku | star Haiku +4.0 | project_deep_dive |
| 73 | Achievements and Impact | 81.3 | 77.3 | Luna | star Luna +4.5 | behavioral |
| 74 | Achievements and Impact | 72.9 | 72.1 | Luna | result Luna +7 | behavioral |
| 75 | Achievements and Impact | 68.7 | 72.1 | Haiku | personalization Haiku +3.6 | behavioral |
| 76 | Achievements and Impact | 87.8 | 74.7 | Luna | relevance Luna +5.3 | behavioral |
| 77 | Achievements and Impact | 58.2 | 78.6 | Haiku | star Haiku +8.5 | project_deep_dive |
| 78 | Achievements and Impact | 66.9 | 74.3 | Haiku | relevance Luna +4 | behavioral |
| 79 | Achievements and Impact | 36.6 | 58.7 | Haiku | star Haiku +11.0 | technical_screening |
| 80 | Achievements and Impact | 68.1 | 88.8 | Haiku | star Haiku +6.5 | behavioral |
| 81 | Communication and Stakeholder Management | 48.1 | 63.7 | Haiku | star Haiku +7.5 | client |
| 82 | Communication and Stakeholder Management | 70.1 | 83.5 | Haiku | star Haiku +6.5 | behavioral |
| 83 | Communication and Stakeholder Management | 79.1 | 73.7 | Luna | action Haiku +3.8 | leadership |
| 84 | Communication and Stakeholder Management | 68.6 | 75.4 | Haiku | personalization Haiku +5.4 | behavioral |
| 85 | Communication and Stakeholder Management | 74.4 | 71.6 | Luna | relevance Luna +4 | behavioral |
| 86 | Communication and Stakeholder Management | 65.1 | 65.9 | Haiku | result Luna +7 | behavioral |
| 87 | Communication and Stakeholder Management | 68.7 | 75 | Haiku | result Haiku +4 | client |
| 88 | Communication and Stakeholder Management | 83 | 76.9 | Luna | relevance Luna +8 | behavioral |
| 89 | Communication and Stakeholder Management | 75.7 | 72.7 | Luna | personalization Haiku +5.8 | behavioral |
| 90 | Communication and Stakeholder Management | 68.6 | 72.3 | Haiku | personalization Haiku +5.8 | behavioral |
| 91 | Ethics, Accountability and Work Values | 62 | 74.5 | Haiku | result Haiku +7 | behavioral |
| 92 | Ethics, Accountability and Work Values | 80 | 76.8 | Luna | star Luna +4.5 | behavioral |
| 93 | Ethics, Accountability and Work Values | 77.4 | 78.1 | Haiku | personalization Haiku +5.8 | behavioral |
| 94 | Ethics, Accountability and Work Values | 60 | 73.7 | Haiku | personalization Haiku +7.6 | behavioral |
| 95 | Ethics, Accountability and Work Values | 74.9 | 78.7 | Haiku | relevance Luna +2 | behavioral |
| 96 | Ethics, Accountability and Work Values | 72.3 | 80.6 | Haiku | personalization Haiku +5.8 | behavioral |
| 97 | Ethics, Accountability and Work Values | 72.8 | 68.7 | Luna | relevance Luna +5.3 | behavioral |
| 98 | Ethics, Accountability and Work Values | 68.7 | 71.3 | Haiku | personalization Haiku +3.6 | behavioral |
| 99 | Ethics, Accountability and Work Values | 65.1 | 73.9 | Haiku | personalization Haiku +3.6 | behavioral |
| 100 | Ethics, Accountability and Work Values | 70.2 | 77 | Haiku | action Haiku +5.5 | behavioral |

## Before vs After (Haiku, winner rerun on optimized prompt - final phase)

| ID | Before | After(final) | Delta |
|---:|---:|---:|---:|
| 1 | 73.4 | 69.8 | -3.6 |
| 2 | 73.3 | 69.7 | -3.6 |
| 3 | 70.2 | 84.2 | 14.0 |
| 4 | 77.5 | 75.7 | -1.8 |
| 5 | 65.9 | 74.8 | 8.9 |
| 6 | 65.5 | 76.6 | 11.1 |
| 7 | 60.4 | 58.2 | -2.2 |
| 8 | 69 | 82.2 | 13.2 |
| 9 | 73 | 69.5 | -3.5 |
| 10 | 72.3 | 79.3 | 7.0 |
| 11 | 77.1 | 79.7 | 2.6 |
| 12 | 78.4 | 81.6 | 3.2 |
| 13 | 79 | 75.4 | -3.6 |
| 14 | 74.2 | 77.9 | 3.7 |
| 15 | 72.1 | 75.3 | 3.2 |
| 16 | 71.6 | 74.8 | 3.2 |
| 17 | 80.3 | 77.9 | -2.4 |
| 18 | 80 | 87 | 7 |
| 19 | 75.2 | 75.4 | 0.2 |
| 20 | 68 | 78.4 | 10.4 |
| 21 | 82.1 | 79.6 | -2.5 |
| 22 | 84.8 | 73.7 | -11.1 |
| 23 | 77 | 72.2 | -4.8 |
| 24 | 88.4 | 88.8 | 0.4 |
| 25 | 75.3 | 77.2 | 1.9 |
| 26 | 70.9 | 74.5 | 3.6 |
| 27 | 79.1 | 76.2 | -2.9 |
| 28 | 83.6 | 72.3 | -11.3 |
| 29 | 71.4 | 79 | 7.6 |
| 30 | 73.7 | 87 | 13.3 |
| 31 | 70.3 | 68.5 | -1.8 |
| 32 | 61.6 | 63.7 | 2.1 |
| 33 | 80.5 | 68.4 | -12.1 |
| 34 | 73.5 | 67.5 | -6.0 |
| 35 | 82.4 | 77.9 | -4.5 |
| 36 | 76.3 | 76.9 | 0.6 |
| 37 | 64.3 | 84.9 | 20.6 |
| 38 | 44.8 | 45.3 | 0.5 |
| 39 | 79.2 | 74.1 | -5.1 |
| 40 | 59.4 | 73 | 13.6 |
| 41 | 73.7 | 69.1 | -4.6 |
| 42 | 84.1 | 73.6 | -10.5 |
| 43 | 69.1 | 75.6 | 6.5 |
| 44 | 82 | 77.5 | -4.5 |
| 45 | 75.8 | 76.6 | 0.8 |
| 46 | 78.7 | 79.6 | 0.9 |
| 47 | 73.1 | 75.4 | 2.3 |
| 48 | 72.7 | 76.4 | 3.7 |
| 49 | 70.3 | 83.3 | 13.0 |
| 50 | 45.6 | 52.6 | 7.0 |
| 51 | 74.5 | 70.1 | -4.4 |
| 52 | 71.1 | 71.7 | 0.6 |
| 53 | 80.8 | 71.3 | -9.5 |
| 54 | 77.4 | 71.1 | -6.3 |
| 55 | 84.8 | 89.8 | 5.0 |
| 56 | 76 | 73.2 | -2.8 |
| 57 | 85.5 | 82.3 | -3.2 |
| 58 | 62.6 | 60.8 | -1.8 |
| 59 | 65.9 | 65.2 | -0.7 |
| 60 | 78 | 77 | -1 |
| 61 | 64.5 | 70.1 | 5.6 |
| 62 | 82.4 | 78.1 | -4.3 |
| 63 | 70.4 | 72.5 | 2.1 |
| 64 | 76 | 78.1 | 2.1 |
| 65 | 77 | 62.4 | -14.6 |
| 66 | 81.3 | 85 | 3.7 |
| 67 | 70.6 | 84.7 | 14.1 |
| 68 | 76.8 | 75.1 | -1.7 |
| 69 | 71.1 | 72.9 | 1.8 |
| 70 | 84.3 | 75.8 | -8.5 |
| 71 | 70.8 | 75.9 | 5.1 |
| 72 | 69.1 | 72.1 | 3.0 |
| 73 | 77.3 | 76.9 | -0.4 |
| 74 | 72.1 | 80.3 | 8.2 |
| 75 | 72.1 | 78.5 | 6.4 |
| 76 | 74.7 | 80.9 | 6.2 |
| 77 | 78.6 | 80.2 | 1.6 |
| 78 | 74.3 | 71.4 | -2.9 |
| 79 | 58.7 | 73 | 14.3 |
| 80 | 88.8 | 78.1 | -10.7 |
| 81 | 63.7 | 60.1 | -3.6 |
| 82 | 83.5 | 80.2 | -3.3 |
| 83 | 73.7 | 81.6 | 7.9 |
| 84 | 75.4 | 75 | -0.4 |
| 85 | 71.6 | 76.9 | 5.3 |
| 86 | 65.9 | 62.9 | -3.0 |
| 87 | 75 | 61.4 | -13.6 |
| 88 | 76.9 | 74.8 | -2.1 |
| 89 | 72.7 | 61.9 | -10.8 |
| 90 | 72.3 | 83.5 | 11.2 |
| 91 | 74.5 | 80.4 | 5.9 |
| 92 | 76.8 | 76.6 | -0.2 |
| 93 | 78.1 | 74.4 | -3.7 |
| 94 | 73.7 | 74.7 | 1.0 |
| 95 | 78.7 | 72.1 | -6.6 |
| 96 | 80.6 | 75.1 | -5.5 |
| 97 | 68.7 | 77.6 | 8.9 |
| 98 | 71.3 | 72.3 | 1.0 |
| 99 | 73.9 | 71.6 | -2.3 |
| 100 | 77 | 72.9 | -4.1 |

Post-optimization head-to-head (intent-final phase, both models on optimized prompt): Luna avg 71.27, Haiku avg 74.88. Full summaries: before.summary.json, final.summary.json, intent-final.summary.json, personalization.summary.json, intent-probes-v2.summary.json in this folder.

