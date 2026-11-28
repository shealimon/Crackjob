# HR screening benchmark — Luna vs Haiku

- Luna model: `gpt-6-luna`
- Haiku model: `claude-haiku-5-5`
- Judge model: `gpt-6.2-sol`
- Scored questions: 20 / 20

## Overall

| Metric | Luna | Haiku |
|---|---:|---:|
| Average score | 88.7 | 83.5 |
| Questions won | 16 | 4 |
| Ties | 0 | 0 |
| Score std dev | 6.4 | 7.8 |
| Average words | 91.1 | 117.7 |
| Average latency ms | 1557 | 1663 |
| Average input tokens | 3373 | 5414 |
| Average output tokens | 111 | 214 |
| Average cost USD | n/a (pricing not configured) | n/a (pricing not configured) |

## Category averages (0–10 criterion score)

| Criterion | Weight | Luna | Haiku |
|---|---:|---:|---:|
| Relevance to the question | 20 | 9.1 | 8.5 |
| Personalization using candidate profile | 20 | 9.1 | 9.1 |
| Natural and conversational English | 15 | 8.2 | 8.1 |
| Professional communication | 10 | 9.1 | 8.6 |
| Answer structure and clarity | 10 | 9.0 | 8.4 |
| Completeness without unnecessary details | 10 | 8.9 | 8.1 |
| Authenticity and credibility | 10 | 8.9 | 7.4 |
| Interview readiness | 5 | 8.4 | 7.7 |

## Group averages (weighted 0–100)

| Group | Luna | Haiku | Questions |
|---|---:|---:|---:|
| Introduction and experience | 91.9 | 91.0 | 5 |
| Job change and motivation | 89.5 | 81.7 | 5 |
| Strengths and weaknesses | 92.1 | 85.4 | 3 |
| Experience and situational | 88.0 | 80.4 | 4 |
| Compensation and availability | 79.5 | 76.2 | 3 |

## Question comparison

| Question | Luna | Haiku | Winner |
|---|---:|---:|---|
| Tell me about yourself | 91.7 | 94.0 | Haiku |
| Walk me through your experience | 90.9 | 88.5 | Luna |
| Current responsibilities | 92.8 | 96.9 | Haiku |
| Current project | 91.0 | 81.0 | Luna |
| Key technical contributions | 93.1 | 94.8 | Haiku |
| Why job change? | 88.4 | 80.9 | Luna |
| Why our company? | 85.8 | 70.8 | Luna |
| Why this position? | 88.0 | 80.0 | Luna |
| Next opportunity | 91.7 | 88.1 | Luna |
| Why should we hire you? | 93.4 | 88.5 | Luna |
| Greatest strengths | 94.5 | 91.0 | Luna |
| Biggest weakness | 86.5 | 77.3 | Luna |
| What makes you different | 95.3 | 88.0 | Luna |
| Challenging situation | 90.8 | 87.3 | Luna |
| Biggest achievement | 89.0 | 76.5 | Luna |
| Disagreement | 83.5 | 72.8 | Luna |
| Pressure and deadlines | 88.8 | 85.0 | Luna |
| CTC and expected salary | 84.8 | 76.0 | Luna |
| Notice period | 89.3 | 82.5 | Luna |
| Other offers | 64.3 | 70.0 | Haiku |

Luna higher: HR-02, HR-04, HR-06, HR-08, HR-07, HR-09, HR-11, HR-10, HR-12, HR-13, HR-14, HR-15, HR-18, HR-16, HR-17, HR-19

Haiku higher: HR-03, HR-01, HR-05, HR-20
