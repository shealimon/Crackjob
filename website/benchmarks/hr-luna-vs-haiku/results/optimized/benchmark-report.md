# HR screening benchmark — Luna vs Haiku

- Luna model: `gpt-6-luna`
- Haiku model: `claude-haiku-5-5`
- Judge model: `gpt-6.2-sol`
- Scored questions: 20 / 20

## Overall

| Metric | Luna | Haiku |
|---|---:|---:|
| Average score | 86.2 | 82.8 |
| Questions won | 14 | 6 |
| Ties | 0 | 0 |
| Score std dev | 9.0 | 7.8 |
| Average words | 87.4 | 117.7 |
| Average latency ms | 1349 | 1663 |
| Average input tokens | 3744 | 5414 |
| Average output tokens | 107 | 214 |
| Average cost USD | n/a (pricing not configured) | n/a (pricing not configured) |

## Category averages (0–10 criterion score)

| Criterion | Weight | Luna | Haiku |
|---|---:|---:|---:|
| Relevance to the question | 20 | 8.4 | 8.5 |
| Personalization using candidate profile | 20 | 9.1 | 8.7 |
| Natural and conversational English | 15 | 7.9 | 8.2 |
| Professional communication | 10 | 8.8 | 8.6 |
| Answer structure and clarity | 10 | 8.6 | 8.4 |
| Completeness without unnecessary details | 10 | 8.4 | 8.2 |
| Authenticity and credibility | 10 | 9.6 | 7.4 |
| Interview readiness | 5 | 8.1 | 7.6 |

## Group averages (weighted 0–100)

| Group | Luna | Haiku | Questions |
|---|---:|---:|---:|
| Introduction and experience | 91.6 | 90.9 | 5 |
| Job change and motivation | 90.5 | 82.5 | 5 |
| Strengths and weaknesses | 90.2 | 83.0 | 3 |
| Experience and situational | 83.6 | 79.7 | 4 |
| Compensation and availability | 69.7 | 74.1 | 3 |

## Question comparison

| Question | Luna | Haiku | Winner |
|---|---:|---:|---|
| Tell me about yourself | 91.3 | 94.0 | Haiku |
| Walk me through your experience | 91.9 | 86.8 | Luna |
| Current responsibilities | 91.3 | 95.8 | Haiku |
| Current project | 91.3 | 82.8 | Luna |
| Key technical contributions | 92.4 | 95.0 | Haiku |
| Why job change? | 91.5 | 81.5 | Luna |
| Why our company? | 82.5 | 75.8 | Luna |
| Why this position? | 92.3 | 78.0 | Luna |
| Next opportunity | 92.3 | 91.0 | Luna |
| Why should we hire you? | 94.0 | 86.0 | Luna |
| Greatest strengths | 92.3 | 88.0 | Luna |
| Biggest weakness | 84.3 | 71.3 | Luna |
| What makes you different | 93.9 | 89.7 | Luna |
| Challenging situation | 90.8 | 85.3 | Luna |
| Biggest achievement | 86.8 | 78.0 | Luna |
| Disagreement | 72.0 | 72.5 | Haiku |
| Pressure and deadlines | 84.8 | 83.0 | Luna |
| CTC and expected salary | 78.3 | 69.0 | Luna |
| Notice period | 70.3 | 78.5 | Haiku |
| Other offers | 60.5 | 74.8 | Haiku |

Luna higher: HR-02, HR-04, HR-06, HR-07, HR-09, HR-08, HR-11, HR-10, HR-12, HR-13, HR-14, HR-15, HR-17, HR-18

Haiku higher: HR-03, HR-01, HR-05, HR-16, HR-20, HR-19
