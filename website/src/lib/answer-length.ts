/**
 * Centralized spoken answer-length selection (no LLM call, no word counting at runtime).
 *
 * Target = round × question category × complexity × intent × follow-up × seniority.
 * Words are estimates: seconds × WPM / 60. Configurable via
 * ANSWER_WORDS_PER_MINUTE (or CRACK_SPOKEN_WPM), default 140, clamped 100–180.
 * Guidelines only — completeness and correctness win over hitting a number.
 */
import type { ExperienceBand } from "@/lib/live-experience";
import { looksLikePracticalExperienceQuestion } from "@/lib/practical-experience";
import type { SolveInterviewRound } from "@/lib/solve-routing";

export const DEFAULT_SPOKEN_WPM = 140;

export type AnswerLengthMode = "SHORT" | "STANDARD" | "DETAILED" | "DISCUSSION";

export type AnswerLengthTarget = {
  mode: AnswerLengthMode;
  category: string;
  minSeconds: number;
  maxSeconds: number;
  minWords: number;
  maxWords: number;
  wpm: number;
  isFollowUp: boolean;
  explicitBrevity: boolean;
  explicitDetail: boolean;
  seniorityNote: string;
};

export function resolveSpokenWpm(): number {
  const raw =
    process.env.ANSWER_WORDS_PER_MINUTE?.trim() ||
    process.env.CRACK_SPOKEN_WPM?.trim() ||
    "";
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_SPOKEN_WPM;
  return Math.max(100, Math.min(180, Math.round(n)));
}

export function wordsForSeconds(seconds: number, wpm = resolveSpokenWpm()): number {
  return Math.max(5, Math.round(((seconds * wpm) / 60) / 5) * 5);
}

const BRIEF_RE =
  /\b(in short|briefly|short answer|be brief|one[- ]?liner?|quick(?:ly)?|in brief|tldr|tl;dr|just the gist|nutshell)\b/i;
const DETAIL_RE =
  /\b(in detail|detailed|elaborate|deep dive|in depth|explain (?:that |it )?(?:in detail|deeply|thoroughly)|go deeper|more detail|walk me through .{0,40}in detail)\b/i;
const FOLLOW_UP_CUE_RE =
  /^(why|how|what|can you|could you|and |but |so |then )|^(that|this|it|those|these)\b|\b(that choice|that decision|that approach|the same|earlier you|you mentioned)\b/i;

export function looksLikeExplicitBrevity(question: string): boolean {
  return BRIEF_RE.test(question);
}
export function looksLikeExplicitDetail(question: string): boolean {
  return DETAIL_RE.test(question);
}
export function looksLikeFollowUpQuestion(
  question: string,
  conversationContext?: string,
): boolean {
  if (!conversationContext?.trim()) return false;
  const q = question.trim();
  return q.length < 160 || FOLLOW_UP_CUE_RE.test(q);
}

/** Lightweight complexity score 0–3 (regex/length only). */
export function questionComplexityScore(question: string): number {
  const q = question.trim();
  let score = 0;
  if (q.length > 160) score += 1;
  if (q.length > 280) score += 1;
  if (
    /\b(trade[- ]?off|scalab|distributed|concurren|consistency|failure|fault|partition|replicat|optimi[sz]|performance|architecture|design decision|root cause|incident|conflict|strateg)/i.test(
      q,
    )
  ) {
    score += 1;
  }
  if ((q.match(/\?/g) ?? []).length > 1 || /\band\b.{0,60}\b(also|additionally)\b/i.test(q)) {
    score += 1;
  }
  return Math.min(3, score);
}

/**
 * A set, or "explain with examples". Same rule for every such question:
 * cover each part. Not a per-topic prompt.
 */
export function looksLikeMultiPartExplanation(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (/\b(principles|pillars)\b/i.test(q)) return true;
  return /\bexamples\b/i.test(q) && /\b(explain|what are|what is|describe|define)\b/i.test(q);
}

/** "A, B, and C" is several items. "A and B" is a pair. */
function looksLikeMultiItemComparison(question: string): boolean {
  const commas = (question.match(/,/g) ?? []).length;
  const ands = (question.match(/\band\b/g) ?? []).length;
  return commas >= 2 || ands >= 2;
}

type Band = readonly [number, number, AnswerLengthMode, string];

function pick(round: SolveInterviewRound, q: string, cx: number, hasCtx: boolean): Band {
  const lower = q.toLowerCase();
  const has = (re: RegExp) => re.test(lower);

  switch (round) {
    case "hr_screening": {
      if (has(/\b(notice period|available to join|joining date|when can you (join|start)|how soon can you (join|start)|availability)\b/))
        return [15, 30, "SHORT", "hr-notice-availability"];
      if (has(/\b(salary|ctc|compensation|expected pay|pay expectation)\b/))
        return [20, 45, "SHORT", "hr-compensation"];
      if (has(/\b(competing offers?|other offers?|offer in hand)\b/))
        return [20, 40, "SHORT", "hr-competing-offers"];
      if (has(/\b(biggest (professional )?achievement|professional achievement|greatest achievement)\b/))
        return [45, 90, "STANDARD", "hr-achievement"];
      if (has(/\b(anything else (you|to)|is there anything else)\b/))
        return [45, 75, "STANDARD", "hr-closing-summary"];
      if (has(/\b(expectations? from (your|the|a) manager|expect from (your|a) manager)\b/))
        return [30, 60, "STANDARD", "hr-manager-expectations"];
      if (has(/\b(tell me about yourself|introduce yourself|about yourself)\b/))
        return [60, 90, "STANDARD", "hr-introduction"];
      if (has(/\b(employment gap|career gap|gap in (your )?(career|employment|resume)|career (transition|change|switch)|job hop|changing careers)\b/))
        return [30, 60, "STANDARD", "hr-gap-transition"];
      if (has(/\b(why (are you )?(looking|leaving|changing)|why (do you want to )?(leave|change|switch)|why (did you )?(leave|left|quit)|why (this|our) (company|role|team|opportunity)|why do you want (this|to join)|why are you interested|interested in (this|the) role|motivat\w*)\b/))
        return [30, 60, "STANDARD", "hr-motivation"];
      if (has(/\b(work style|working style|work environment|hobbies|hobby|free time|night shifts?|time ?zone|contract (role|position|basis)|remote|hybrid)\b/))
        return [20, 45, "SHORT", "hr-preference"];
      if (has(/\b(describe you|say about you|different from|stand out|what do you know about|know about (our|the) company)\b/))
        return [30, 60, "STANDARD", "hr-self-perception"];
      if (has(/\b(career goals?|future plans?|five years|5 years|where do you see yourself|looking for in your next|next opportunity|next role)\b/))
        return [30, 60, "STANDARD", "hr-career-goals"];
      if (has(/\b(strengths?|weakness(?:es)?|development area)\b/))
        return [45, 75, "STANDARD", "hr-strengths-weaknesses"];
      if (has(/\b(current role|current job|responsibilities|what do you do (at|in)|your (typical )?day|current project|explain (?:your )?(?:current )?project)\b/))
        return [45, 75, "STANDARD", "hr-current-role"];
      if (has(/\b(disagree\w*|challenging situation|handle pressure|tight deadlines?|under pressure)\b/))
        return [45, 75, "STANDARD", "hr-situational"];
      if (has(/\b(walk me through|resume|previous (role|experience|job)|experience overview|career|(?:kind|types?|sort) of projects?|projects? (have|did) you|your projects?)\b/))
        return [45, 90, "STANDARD", "hr-experience-career"];
      // Generic fallback for unseen HR wording: short yes/no style stays brief, open "what/how/why" asks get a real answer.
      if (/^(do|are|can|could|would|will|have|did|were|is)\s+you\b/.test(lower) && q.length <= 110)
        return [20, 40, "SHORT", "hr-direct"];
      return [30, 60, "STANDARD", "hr-general"];
    }
    case "technical_screening": {
      if (looksLikeMultiPartExplanation(q)) {
        return /\b(examples|explain|practical|apply)\b/i.test(q)
          ? [60, 110, "STANDARD", "technical-multipart"]
          : [45, 80, "STANDARD", "technical-multipart"];
      }
      if (has(/\b(vs\.?|versus|difference between|differences between|compare|when (would|should) you (use|choose|pick))\b/))
        return looksLikeMultiItemComparison(q)
          ? [60, 100, "STANDARD", "technical-comparison"]
          : [40, 60, "STANDARD", "technical-comparison-pair"];
      if (has(/\b(troubleshoot|debug|diagnos|root cause|production (issue|incident|bug)|intermittent|failing|not working|error)\b/))
        return [60, 120, "DETAILED", "technical-troubleshooting"];
      if (has(/\b(performance|optimi[sz]|slow|latency|memory (leak|usage)|bottleneck)\b/) && has(/\b(improve|optimi|slow|performance|reduce|handle|fix|diagnos)/))
        return [60, 120, "DETAILED", "technical-performance"];
      // "How have you used caching in your application?" — one focused work example, not a lecture.
      if (looksLikePracticalExperienceQuestion(q))
        return cx >= 2 ? [60, 100, "STANDARD", "technical-practical-experience"] : [45, 90, "STANDARD", "technical-practical-experience"];
      if (
        cx === 0 &&
        (has(/\b(full form|acronym|abbreviation|stands for)\b/) ||
          (/^(what is|what are|define|what does .{0,40} mean)\b/.test(lower) && q.length < 90))
      )
        return [20, 40, "SHORT", "technical-definition"];
      if (cx >= 2 || has(/\b(distributed|concurrency|thread|race condition|deadlock|scalab|internals|under the hood|trade[- ]?off)\b/))
        return cx >= 2 ? [60, 150, "DETAILED", "technical-complex"] : [60, 120, "DETAILED", "technical-complex"];
      if (
        has(
          /\bhow (?:would|do|did|will|can|could|should) you (?:implement|apply|add|enforce|secure|handle|set up|build|make)\b/,
        ) &&
        !has(
          /\b(distributed|multi[- ]instance|across (?:multiple )?(?:servers|instances|nodes|pods)|\bredis\b|race condition|concurrency|at scale|millions|billions|kubernetes|sharding|failover|partition)\b/,
        )
      )
        return [35, 55, "STANDARD", "technical-implementation-practical"];
      if (has(/\b(implement|write (a|the)? ?(query|code|function)|how would you (build|secure|handle|design)|sql|query)\b/))
        return cx >= 1 ? [60, 120, "DETAILED", "technical-implementation"] : [45, 75, "STANDARD", "technical-implementation"];
      if (has(/\b(explain (this|the following|that) code|what does (this|the following) code|walk me through (this|the) code|code (snippet|below|above))\b/))
        return [45, 90, "STANDARD", "technical-code-explanation"];
      if (has(/\bhow (does|do|is|are) .{0,60}\b(work|works|handled|implemented|stored|executed)\b|\bhow (does|do)\b|\bhow .{0,60}\bworks\b/))
        return [45, 75, "STANDARD", "technical-mechanism"];
      if (has(/\bwhy (is|are|do|would|should) .{0,50}\b(used|use|need|needed|important|preferred)\b|\bwhy use\b/))
        return [30, 60, "STANDARD", "technical-why-used"];
      if (has(/\b(full form|acronym|abbreviation|stands for)\b/))
        return [20, 40, "SHORT", "technical-definition"];
      return [40, 75, "STANDARD", "technical-concept"];
    }
    case "sql_database": {
      if (has(/\b(vs\.?|versus|difference between|differences between|compare|when (would|should) you (use|choose|pick))\b/))
        return looksLikeMultiItemComparison(q)
          ? [55, 100, "STANDARD", "sql-comparison"]
          : [45, 80, "STANDARD", "sql-comparison-pair"];
      if (has(/\b(what (does|would|will) (this |the )?query (return|output)|expected output|output of (this |the )?query|predict the (output|result))\b/))
        return [30, 60, "STANDARD", "sql-output"];
      if (has(/\b(fix|debug|wrong|incorrect|bug)\b/) && has(/\b(query|sql|select)\b/))
        return [45, 90, "STANDARD", "sql-debug"];
      if (
        (has(/\b(write|show|give|draft)\b/) && has(/\b(query|sql)\b/)) ||
        has(/\b(second|nth|third|2nd|3rd)[-\s]+highest\b/) ||
        has(/\b(duplicate (?:rows|records)|find duplicates|running totals?|cumulative sums?|highest[- ]paid|top\s+(?:\d+|three|two|five|ten|n)\s+highest)\b/) ||
        (/^(find|retrieve|fetch|get|list|select|return|calculate|compute)\b/.test(lower) &&
          has(/\b(employees?|departments?|customers?|orders?|salar(?:y|ies)|table|records?|rows?|consecutive)\b/))
      )
        return [45, 95, "STANDARD", "sql-query"];
      if (has(/\boptimi[sz]\w*\b|\btroubleshoot\b|\bslow\b.{0,20}\bquer|\bexecution plan\b|\bquery plan\b|\bexplain analyze\b|\bn\+1\b/))
        return [60, 120, "DETAILED", "sql-performance"];
      if (has(/\b(schema|normali\w*|denormali\w*|1nf|2nf|3nf|shard\w*|replicat\w*|architect\w*|partition\w*|consistency|backup|recovery)\b/))
        return [60, 120, "DETAILED", "sql-design"];
      if (has(/\b(isolation levels?|clustered and non[- ]clustered|row_number|dense_rank)\b/) || looksLikeMultiPartExplanation(q))
        return [55, 100, "STANDARD", "sql-multipart"];
      if (looksLikePracticalExperienceQuestion(q))
        return [45, 90, "STANDARD", "sql-experience"];
      if (
        cx === 0 &&
        (/^(what is|what are|define|what does .{0,40} mean)\b/.test(lower) && q.length < 100)
      )
        return [20, 45, "SHORT", "sql-definition"];
      if (cx >= 2) return [60, 120, "DETAILED", "sql-complex"];
      return [40, 80, "STANDARD", "sql-concept"];
    }
    case "coding_dsa": {
      if (has(/\b(time complexity|space complexity|big ?o|complexity of)\b/))
        return [15, 30, "DISCUSSION", "dsa-complexity"];
      if (has(/\b(dry run|trace|test case|walk through .{0,30}(example|input))\b/))
        return cx >= 2 ? [60, 120, "DISCUSSION", "dsa-dry-run"] : [30, 90, "DISCUSSION", "dsa-dry-run"];
      if (has(/\b(code|implement|write the solution|show me the code)\b/))
        return [30, 90, "DISCUSSION", "dsa-code-explanation"];
      if (!hasCtx) return [15, 45, "DISCUSSION", "dsa-clarification"];
      if (has(/\b(approach|how would you (solve|approach)|algorithm|strategy|optim)\b/))
        return [30, 90, "DISCUSSION", "dsa-approach"];
      return [30, 90, "DISCUSSION", "dsa-stage"];
    }
    case "project_deep_dive": {
      if (has(/\b(architecture|architectural|system design of|high.level design|components|data flow|microservice)\b/))
        return cx >= 2 ? [60, 90, "DETAILED", "project-architecture"] : [40, 60, "STANDARD", "project-architecture"];
      if (has(/\b(incident|outage|production issue|debugging|root cause|failure|broke)\b/))
        return cx >= 2 ? [75, 150, "DETAILED", "project-incident"] : [60, 120, "STANDARD", "project-incident"];
      if (has(/\b(performance|optimi[sz]|latency|throughput|slow|cache|caching|query tuning)\b/))
        return [60, 120, "DETAILED", "project-performance"];
      if (has(/\b(trade[- ]?off|why (did you )?(choose|pick|use)|alternative|decision|database choice|tech stack choice)\b/))
        return cx >= 2 ? [60, 120, "DETAILED", "project-decision"] : [45, 90, "STANDARD", "project-decision"];
      if (has(/\b(your (role|contribution|ownership)|what did you (own|build|do)|impact|outcome|result|measurable)\b/))
        return [45, 90, "STANDARD", "project-ownership-impact"];
      if (has(/\b(walk me through|tell me about your (project|work)|overview|deep dive|end.to.end)\b/))
        return [60, 120, "STANDARD", "project-overview"];
      if (has(/\b(primary users|target users|customer job|user needs|problems users|this product different|main objective)\b/))
        return [35, 70, "STANDARD", "project-users"];
      if (has(/\b(product requirement|written requirement|requested feature|gathered and validated)\b/))
        return [40, 80, "STANDARD", "project-requirements"];
      if (has(/\b(roadmap|depriorit|initial (?:product )?release|developed first|later release)\b/))
        return [40, 80, "STANDARD", "project-roadmap"];
      if (has(/\b(measure whether|users do differently|assumption about users|improve this product|product feature was successful)\b/))
        return [40, 80, "STANDARD", "project-outcome"];
      return [40, 80, "STANDARD", "project-product"];
    }
    case "lld": {
      if (!hasCtx) return [30, 90, "DISCUSSION", "lld-clarifying"];
      if (has(/\b(code|implement|write (?:the |a )?(?:code|method|class|implementation)|modify (?:the )?(?:code|method|class)|refactor|unit tests?|review (?:this|the|your) code)\b/))
        return [30, 75, "DISCUSSION", "lld-code"];
      if (has(/\b(concurren|thread[- ]?safe|race|deadlock|lock|mutex|atomic|simultaneous|double[- ]?book|idempoten|rollback|transact|partial failure)\b/))
        return [45, 105, "DISCUSSION", "lld-concurrency-failure"];
      if (has(/\b(pattern|factory|singleton|observer|strategy|adapter|decorator|state pattern|builder|command|template method)\b/))
        return [30, 90, "DISCUSSION", "lld-pattern"];
      if (has(/\b(solid|single responsibility|open.closed|liskov|interface segregation|dependency inversion|trade[- ]?off|extensib)\b/))
        return [45, 105, "DISCUSSION", "lld-solid-tradeoffs"];
      if (has(/\b(edge case|corner case|exception|error handling|failure|retry|invalid input)\b/))
        return [35, 90, "DISCUSSION", "lld-edge-failure"];
      if (has(/\b(class|classes|object|entit|relationship|uml|schema|model|interface|responsibilit|workflow)\b/))
        return cx >= 2 ? [75, 135, "DISCUSSION", "lld-class-design"] : [45, 105, "DISCUSSION", "lld-class-design"];
      return [35, 90, "DISCUSSION", "lld-section"];
    }
    case "system_design": {
      if (!hasCtx && !has(/\b(architecture|database|api|scal|cach|queue|partition|replicat|trade|failure)\b/))
        return [20, 45, "DISCUSSION", "hld-opening-scope"];
      if (has(/\b(cache|caching|queue|kafka|replicat|partition|shard)\b/))
        return [45, 120, "DISCUSSION", "hld-infra-topic"];
      if (has(/\b(api|endpoint|contract|rest|grpc)\b/)) return [45, 120, "DISCUSSION", "hld-api"];
      if (has(/\b(database|data model|schema|storage|sql|nosql|index)\b/))
        return cx >= 2 ? [75, 150, "DISCUSSION", "hld-data"] : [60, 120, "DISCUSSION", "hld-data"];
      if (has(/\b(trade[- ]?off|failure|failover|consistency|availability|single point)\b/))
        return cx >= 2 ? [75, 150, "DISCUSSION", "hld-tradeoffs-failure"] : [60, 120, "DISCUSSION", "hld-tradeoffs-failure"];
      if (has(/\b(scal|bottleneck|load|traffic|qps|throughput|latency)\b/))
        return cx >= 2 ? [75, 150, "DISCUSSION", "hld-scalability"] : [60, 120, "DISCUSSION", "hld-scalability"];
      if (has(/\b(requirement|functional|non.functional|scope|clarify)\b/))
        return [60, 120, "DISCUSSION", "hld-requirements"];
      if (has(/\b(architecture|high.level|components|design (a|the|twitter|instagram|youtube|uber))\b/))
        return cx >= 2 ? [90, 150, "DISCUSSION", "hld-architecture"] : [75, 120, "DISCUSSION", "hld-architecture"];
      return [60, 120, "DISCUSSION", "hld-section"];
    }
    case "behavioral": {
      // Guide only: simple asks stay short; an example has room for context, actions, and the result.
      if (has(/\b(weakness|improvement area|area (of|for) improvement|development area)\b/))
        return [20, 35, "SHORT", "behavioral-weakness"];
      if (has(/\b(feedback|criticism)\b/))
        return has(/\b(tell me about a time|describe a time|give me an example|a situation|when you)\b/)
          ? [50, 75, "STANDARD", "behavioral-feedback"]
          : [20, 35, "SHORT", "behavioral-feedback"];
      if (has(/\b(pressure|tight deadline|multiple priorities|stress\w*)\b/) && !has(/\b(conflict|disagree)\b/))
        return [20, 35, "SHORT", "behavioral-pressure"];
      if (!has(/\b(tell me about a time|describe a time|describe a (?:conflict|disagreement|mistake|failure|situation)|give me an example|example of|when you|a situation|how do you (handle|deal|manage|respond|cope|approach)|how did you|have you ever|how have you|what did you learn|most challenging|biggest challenge|achievement|accomplishment|proudest|biggest success|conflict with|disagreed with)\b/))
        return [20, 35, "SHORT", "behavioral-simple"];
      if (has(/\b(teamwork|collaborat|worked (with|together)|team player)\b/))
        return [50, 75, "STANDARD", "behavioral-teamwork"];
      if (has(/\b(achievement|accomplishment|proud|success)\b/))
        return [50, 75, "STANDARD", "behavioral-achievement"];
      if (has(/\b(conflict|disagree|difficult|ambigu|ethical|dilemma|failure|failed|mistake|leadership|ownership|took charge|led )\b/) || cx >= 2)
        return [50, 75, "STANDARD", "behavioral-complex"];
      return [50, 75, "STANDARD", "behavioral-standard"];
    }
    case "leadership": {
      if (has(/\b(strateg|organi[sz]ation|roadmap|vision|long.term|business impact at scale)\b/))
        return cx >= 2 ? [90, 150, "DETAILED", "leadership-strategic"] : [75, 120, "STANDARD", "leadership-strategic"];
      if (has(/\b(mentor|coach|grow|develop (team|people|engineer)|performance (review|management))\b/))
        return [60, 135, "STANDARD", "leadership-mentoring"];
      if (has(/\b(team|manage|conflict|decision|priorit|stakeholder|delegate)\b/))
        return [60, 120, "STANDARD", "leadership-management"];
      return [60, 105, "STANDARD", "leadership"];
    }
    case "client": {
      if (has(/\b(introduce yourself|tell me about yourself|about yourself)\b/))
        return [45, 75, "STANDARD", "client-introduction"];
      if (has(/\b(disagree\w*|push back|client insists|not convinced|conflicting)\b/))
        return [60, 120, "STANDARD", "client-disagreement"];
      if (has(/\b(changing requirements?|requirement changes?|scope changes?|change requests?|new requirements?|changes? (the|their|in) requirements?)\b/))
        return [60, 120, "STANDARD", "client-change"];
      if (has(/\b(clarify|what do you mean|requirements?|scope|confirm)\b/) && q.length < 90)
        return [30, 60, "STANDARD", "client-requirement-clarification"];
      if (has(/\b(propose|proposal|proposed solution|recommend|suggest (a|the) (solution|approach))\b/))
        return [60, 120, "STANDARD", "client-solution"];
      if (has(/\b(client wants|client says|client is|client asks|scenario|problem|issue|delay|unhappy|angry|escalat|deadline|missing|dashboard|slow|bug|broken|not working|crash\w*|outage|complain\w*|insists|expects)\b/))
        return cx >= 2 ? [75, 120, "DETAILED", "client-scenario"] : [60, 105, "STANDARD", "client-scenario"];
      if (has(/\b(keep|update|updated|inform|communicat\w*|report|progress|status)\b/))
        return [45, 90, "STANDARD", "client-communication"];
      if (has(/\b(delay|delayed|behind schedule|risk|at risk|miss (the )?deadline)\b/))
        return [45, 90, "STANDARD", "client-delay-risk"];
      if (has(/\b(limitation|limitations|not (technically )?feasible|cannot (do|support|deliver)|constraint)\b/))
        return [45, 90, "STANDARD", "client-limitation"];
      if (has(/\b(delivery|deliver|timeline|estimate|when (can|will) (you|it)|expectation)\b/))
        return [45, 90, "STANDARD", "client-delivery"];
      if (has(/\b(explain|technical|api|architecture|how (does|would)|implement)\b/))
        return [45, 90, "STANDARD", "client-technical"];
      return [20, 45, "SHORT", "client-direct"];
    }
    case "hiring_manager": {
      if (has(/\b(do you have any questions|questions for (us|me|the team))\b/))
        return [30, 60, "SHORT", "hm-questions-for-interviewer"];
      if (has(/\b(strateg|complex|long.term|vision|roadmap|organi[sz])\b/) && cx >= 1)
        return [90, 150, "DETAILED", "hm-strategic"];
      if (has(/\b(difficult (technical )?decision|technical decision|decision you made|trade[- ]?off.*decision|chose between)\b/))
        return [60, 120, "STANDARD", "hm-technical-decision"];
      if (has(/\b(competing priorities|prioriti[sz]|multiple (projects|priorities|deadlines)|trade[- ]?offs?)\b/))
        return [60, 120, "STANDARD", "hm-prioritization"];
      if (has(/\b(business impact|business value|impact of your|revenue|cost (saving|reduction)|customer impact)\b/))
        return [60, 120, "STANDARD", "hm-business-impact"];
      if (has(/\b(mentor\w*|leadership|led (a|the) team|leading)\b/))
        return [60, 120, "STANDARD", "hm-leadership-mentoring"];
      if (has(/\b(achievement|accomplishment|ownership|owned|impact|proud)\b/))
        return [60, 120, "STANDARD", "hm-ownership-achievement"];
      if (has(/\b(why should we hire|why hire you)\b/))
        return [60, 90, "STANDARD", "hm-fit"];
      if (has(/\b(expectations? (from|of) (the|this) role|what do you expect|looking for in (the|this|your next) role)\b/))
        return [45, 90, "STANDARD", "hm-expectations"];
      if (has(/\b(strength\w*|development areas?|weakness\w*|role fit|good fit|first (30|60|90))\b/))
        return [45, 90, "STANDARD", "hm-strengths-fit"];
      if (
        has(
          /\b(what a product is for|business objective|product outcome|product result|user needs|business opportunity|product trade-off|delivery interests|customer feedback|product goal)\b/,
        )
      )
        return [60, 120, "STANDARD", "hm-product-judgment"];
      if (has(/\b(career|goal|motivation|why (do you want|you want|this|our)|future|where do you see)\b/))
        return [45, 90, "STANDARD", "hm-goals-motivation"];
      return [45, 90, "STANDARD", "hiring-manager"];
    }
    default: {
      if (has(/^(what is|what are|define|when is)\b/)) return [20, 40, "SHORT", "general-definition"];
      if (cx >= 2) return [75, 120, "DETAILED", "general-complex"];
      return [40, 75, "STANDARD", "general"];
    }
  }
}

function seniorityNote(band?: ExperienceBand | string | null, years?: number | null): string {
  const y = typeof years === "number" && Number.isFinite(years) ? years : null;
  const senior =
    band === "senior" || band === "staff" || band === "principal" || (y !== null && y >= 8);
  const junior = band === "fresher" || band === "early" || (y !== null && y <= 4);
  if (senior)
    return "Seniority: senior depth inside the same target — ownership, trade-offs, reliability and evidenced impact where relevant; do not add minutes for seniority alone.";
  if (junior)
    return "Seniority: aim for the lower half of the target — fundamentals and concrete practical steps; do not pad to sound senior.";
  return "Seniority: mid-band depth inside the target — implementation and ownership on what was asked.";
}

export function classifyAnswerLength(input: {
  round: SolveInterviewRound;
  question: string;
  conversationContext?: string;
  experienceBand?: ExperienceBand | string | null;
  experienceYears?: number | null;
}): AnswerLengthTarget {
  const q = input.question.trim();
  const hasCtx = Boolean(input.conversationContext?.trim());
  const cx = questionComplexityScore(q);
  const explicitBrevity = looksLikeExplicitBrevity(q);
  const explicitDetail = looksLikeExplicitDetail(q);
  const isFollowUp = looksLikeFollowUpQuestion(q, input.conversationContext);

  let [minSec, maxSec, mode, category] = pick(input.round, q, cx, hasCtx);

  // Follow-ups: only the new slice — shorter unless detail was requested.
  if (isFollowUp && !explicitDetail) {
    category = `${category}+follow-up`;
    if (input.round === "behavioral") {
      // New slice only — shorter than a full story, still long enough to answer.
      minSec = Math.min(minSec, 20);
      maxSec = Math.min(maxSec, 45);
      mode = "SHORT";
    } else {
      maxSec = Math.min(maxSec, input.round === "project_deep_dive" ? 105 : 90);
      minSec = Math.min(minSec, 30);
      if (mode === "DETAILED") mode = "STANDARD";
    }
  }
  if (explicitBrevity) {
    category = `${category}+brief-requested`;
    mode = mode === "DISCUSSION" ? "DISCUSSION" : "SHORT";
    minSec = Math.min(minSec, 15);
    maxSec = Math.min(maxSec, 45);
  } else if (explicitDetail) {
    category = `${category}+detail-requested`;
    if (mode === "SHORT" || mode === "STANDARD") mode = "DETAILED";
    maxSec = Math.min(180, Math.round(maxSec * 1.3));
    minSec = Math.round(minSec * 1.2);
  }
  if (minSec > maxSec) minSec = Math.max(10, Math.floor(maxSec * 0.6));

  const wpm = resolveSpokenWpm();
  return {
    mode,
    category,
    minSeconds: minSec,
    maxSeconds: maxSec,
    minWords: wordsForSeconds(minSec, wpm),
    maxWords: wordsForSeconds(maxSec, wpm),
    wpm,
    isFollowUp,
    explicitBrevity,
    explicitDetail,
    seniorityNote: seniorityNote(input.experienceBand, input.experienceYears),
  };
}

const CODE_HEAVY_ROUNDS: ReadonlySet<SolveInterviewRound> = new Set([
  "coding_dsa",
  "lld",
  "system_design",
]);

/**
 * Haiku spends a loose completion budget, so spoken rounds are held to the
 * word ceiling `classifyAnswerLength` already picked for this question.
 * Coding, LLD, and HLD keep the caller's budget — those replies include code.
 */
export function modelOutputTokenBudget(
  model: string,
  fallback: number,
  input: {
    round: SolveInterviewRound;
    question: string;
    conversationContext?: string;
    experienceBand?: ExperienceBand | string | null;
    experienceYears?: number | null;
    exampleFence?: boolean;
  },
): number {
  if (!/haiku/i.test(model.trim())) return fallback;
  if (CODE_HEAVY_ROUNDS.has(input.round)) return fallback;
  const target = classifyAnswerLength(input);
  const spokenTokens = Math.ceil(target.maxWords * 1.7) + 48;
  // A class or query example is a few hundred tokens. 240 was used up by the
  // spoken answer, so the fence stopped mid-line and the code card never closed.
  const fenceTokens = input.exampleFence ? 720 : 0;
  return Math.min(fallback, Math.max(180, spokenTokens + fenceTokens));
}

export function buildAnswerLengthUserBlock(input: {
  round: SolveInterviewRound;
  question: string;
  conversationContext?: string;
  experienceBand?: ExperienceBand | string | null;
  experienceYears?: number | null;
}): string {
  const t = classifyAnswerLength(input);
  const follow = t.isFollowUp
    ? " Follow-up: answer ONLY the newly asked slice in this reply; do not repeat the prior answer. If they asked you to write, show, or code it, produce that query or snippet after the speech using the previous example. Do not ask for table names or leave the fence empty."
    : "";
  const stage =
    t.mode === "DISCUSSION"
      ? " Discussion round: this target is for THIS reply/section only — never the whole solution/design in one reply; stricter stage caps win."
      : "";
  const comparison =
    t.category === "technical-comparison-pair"
      ? " Two things: stay near one minute. One work example only. Do not add a second example or a second design topic."
      : t.category.startsWith("technical-comparison")
        ? " Several named things: one sentence each with its defining properties, then one line on when we would use them."
        : "";
  const practicalImplement =
    t.category === "technical-implementation-practical"
      ? " Practical implement/handle/secure: ONE short paragraph (about 30–45 seconds). Where you enforce it → what you key on → named approach in plain words → reject/block response. At most ONE extra phrase on shared state across instances — no second paragraph. No monitoring, testing plans, Redis outage runbooks, or failure-mode essays unless they asked."
      : "";
  const practicalExperience =
    t.category.startsWith("technical-practical-experience")
      ? " Work-example ask: one focused example (context → implementation → why → outcome only if known) inside this window; the technical mechanism must still be explained correctly."
      : "";
  const behavioral =
    input.round === "behavioral"
      ? t.mode === "SHORT"
        ? " Behavioral: this is a brief ask — answer in a few clear sentences inside the target."
        : " Behavioral story ask: deliver ONE complete interview answer in this turn — short situation, most words on what you personally did and said with others, then result and lesson. Aim near the MIDDLE of the word range (~" +
          Math.round((t.minWords + t.maxWords) / 2) +
          " words). Too thin (one or two sentences, no actions, or no result) fails the interview; do not pad past the maximum."
      : "";
  // Phased design rounds (DSA / LLD / HLD) keep their own stage rules; the code split is for direct-answer rounds.
  const codeSplit = PHASED_LENGTH_ROUNDS.has(input.round) ? "" : `\n${CODE_SPOKEN_SPLIT_RULE}`;
  const lldCode =
    t.category.startsWith("lld-code")
      ? " LLD implementation: that ceiling is the spoken explanation only. After the brief spoken rationale, the fenced working code in the Settings language, example usage, and tests do not count toward it — never stub methods or skip validation/locking to stay under the word number."
      : "";
  return `THIS-TURN ANSWER LENGTH (dynamic guideline — completeness and correctness win; do not pad or cut facts to hit a number):
Target ~${t.minSeconds}–${t.maxSeconds} seconds spoken (~${t.minWords}–${t.maxWords} words at ${t.wpm} wpm) — mode ${t.mode} (${t.category}). ${input.round === "behavioral" && t.mode !== "SHORT" ? "Completeness for this story wins — use the middle of the range, not a teaser." : input.round === "behavioral" ? "Stay inside the short target." : "Aim near the MIDDLE of the range; the maximum is a hard ceiling, not a goal."} Then stop; no filler, repeated points, or unrelated extras.${comparison}${practicalImplement}${practicalExperience}${behavioral}${follow}${stage}${lldCode}
${t.seniorityNote}${codeSplit}`;
}

const PHASED_LENGTH_ROUNDS: ReadonlySet<SolveInterviewRound> = new Set([
  "coding_dsa",
  "lld",
  "system_design",
]);

/** Code is displayed separately from speech, so it never counts toward the spoken target. */
const CODE_SPOKEN_SPLIT_RULE = `CODE vs SPOKEN LENGTH: the target above measures SPOKEN words only. Fenced code or SQL (and identifiers/comments inside the fence) is NOT counted — put it in its own fence after the spoken explanation, and never cut or stretch the spoken part because an example is present. The 1–3 sentences that explain the example's key logic ARE spoken and count. When DIRECT-ANSWER ILLUSTRATIVE EXAMPLE applies, include that one fence after speech. Otherwise do not add a fence unless they asked for code, a query, or a snippet. Do not add one just to illustrate, and do not translate the answer into another language (for example pandas after a SQL explanation).`;

// ── Spoken-length measurement (code excluded) ───────────────────────────────

const FENCED_BLOCK_RE = /```[^\n`]*\r?\n[\s\S]*?```/g;
const OPEN_FENCE_TAIL_RE = /```[^\n`]*\r?\n[\s\S]*$/;

export type SpokenCodeSplit = {
  /** Text the candidate says aloud — fenced code removed. */
  spoken: string;
  /** Fenced code blocks, in order (inner code only). */
  codeBlocks: string[];
};

/** Separates the spoken answer from fenced code. An unterminated trailing fence (streaming) counts as code. */
export function splitSpokenAndCode(text: string): SpokenCodeSplit {
  const codeBlocks: string[] = [];
  const collect = (block: string) => {
    const inner = block.replace(/^```[^\n]*\r?\n/, "").replace(/```\s*$/, "");
    codeBlocks.push(inner.replace(/\s+$/, ""));
  };
  let spoken = text.replace(FENCED_BLOCK_RE, (block) => {
    collect(block);
    return "\n";
  });
  spoken = spoken.replace(OPEN_FENCE_TAIL_RE, (block) => {
    collect(block);
    return "\n";
  });
  return { spoken: spoken.replace(/\n{3,}/g, "\n\n").trim(), codeBlocks };
}

/** Words the candidate would speak. Inline `code` words count (they are read aloud); fenced code does not. */
export function countSpokenWords(text: string): number {
  const { spoken } = splitSpokenAndCode(text);
  const words = spoken
    .replace(/`/g, "")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w));
  return words.length;
}

export function estimateSpokenSeconds(text: string, wpm = resolveSpokenWpm()): number {
  return Math.round((countSpokenWords(text) / wpm) * 60);
}

export type SpokenLengthReport = {
  spokenWords: number;
  spokenSeconds: number;
  codeBlocks: number;
  codeLines: number;
  /** Words you would have counted if code were (wrongly) included. */
  rawWordsIncludingCode: number;
  withinTarget: boolean;
  overBy: number;
};

/** Compares an answer's SPOKEN part to its target — fenced code never changes the result. */
export function measureSpokenLength(
  text: string,
  target: Pick<AnswerLengthTarget, "minWords" | "maxWords" | "wpm">,
): SpokenLengthReport {
  const { codeBlocks } = splitSpokenAndCode(text);
  const spokenWords = countSpokenWords(text);
  const rawWordsIncludingCode = text
    .replace(/`/g, "")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return {
    spokenWords,
    spokenSeconds: Math.round((spokenWords / target.wpm) * 60),
    codeBlocks: codeBlocks.length,
    codeLines: codeBlocks.reduce((n, b) => n + (b ? b.split(/\r?\n/).length : 0), 0),
    rawWordsIncludingCode,
    withinTarget: spokenWords <= target.maxWords,
    overBy: Math.max(0, spokenWords - target.maxWords),
  };
}
