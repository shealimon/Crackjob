# HR screening benchmark — Luna vs Haiku

- Luna model: `gpt-6-luna`
- Haiku model: `claude-haiku-5-5`
- Judge model: `gpt-6.2-sol`
- Scored questions: 20 / 20

## Overall

| Metric | Luna | Haiku |
|---|---:|---:|
| Average score | 86.3 | 83.5 |
| Questions won | 15 | 5 |
| Ties | 0 | 0 |
| Score std dev | 8.3 | 6.8 |
| Average words | 85.0 | 117.7 |
| Average latency ms | 1474 | 1663 |
| Average input tokens | 3687 | 5414 |
| Average output tokens | 103 | 214 |
| Average cost USD | n/a (pricing not configured) | n/a (pricing not configured) |

## Category averages (0–10 criterion score)

| Criterion | Weight | Luna | Haiku |
|---|---:|---:|---:|
| Relevance to the question | 20 | 8.6 | 8.6 |
| Personalization using candidate profile | 20 | 9.0 | 9.0 |
| Natural and conversational English | 15 | 7.7 | 8.1 |
| Professional communication | 10 | 8.8 | 8.6 |
| Answer structure and clarity | 10 | 8.7 | 8.4 |
| Completeness without unnecessary details | 10 | 8.5 | 8.2 |
| Authenticity and credibility | 10 | 9.5 | 7.3 |
| Interview readiness | 5 | 8.1 | 7.5 |

## Group averages (weighted 0–100)

| Group | Luna | Haiku | Questions |
|---|---:|---:|---:|
| Introduction and experience | 90.8 | 90.2 | 5 |
| Job change and motivation | 89.2 | 83.0 | 5 |
| Strengths and weaknesses | 90.1 | 83.1 | 3 |
| Experience and situational | 81.4 | 82.0 | 4 |
| Compensation and availability | 76.7 | 75.9 | 3 |

## Question comparison

| Question | Luna | Haiku | Winner |
|---|---:|---:|---|
| Tell me about yourself | 85.3 | 92.8 | Haiku |
| Walk me through your experience | 93.9 | 86.5 | Luna |
| Current responsibilities | 90.3 | 95.3 | Haiku |
| Current project | 91.3 | 81.3 | Luna |
| Key technical contributions | 93.4 | 94.9 | Haiku |
| Why job change? | 90.2 | 80.5 | Luna |
| Why our company? | 79.0 | 78.0 | Luna |
| Why this position? | 90.0 | 79.9 | Luna |
| Next opportunity | 92.8 | 89.7 | Luna |
| Why should we hire you? | 93.9 | 86.8 | Luna |
| Greatest strengths | 92.3 | 88.0 | Luna |
| Biggest weakness | 85.0 | 71.3 | Luna |
| What makes you different | 92.9 | 89.9 | Luna |
| Challenging situation | 89.3 | 85.3 | Luna |
| Biggest achievement | 86.5 | 79.5 | Luna |
| Disagreement | 63.5 | 77.5 | Haiku |
| Pressure and deadlines | 86.3 | 85.8 | Luna |
| CTC and expected salary | 75.5 | 74.0 | Luna |
| Notice period | 86.5 | 77.8 | Luna |
| Other offers | 68.0 | 76.0 | Haiku |

Luna higher: HR-02, HR-04, HR-06, HR-07, HR-08, HR-09, HR-10, HR-11, HR-12, HR-13, HR-14, HR-15, HR-18, HR-17, HR-19

Haiku higher: HR-03, HR-01, HR-05, HR-16, HR-20
