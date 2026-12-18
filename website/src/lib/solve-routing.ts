import type { InterviewModeId } from "@/lib/constants";
import { questionNeedsResume } from "@/lib/prompts";
import {
  looksLikePracticalExperienceQuestion,
  looksLikeTechnologyPracticeQuestion,
} from "@/lib/practical-experience";
import { looksLikeCorrectionOfPriorAnswer } from "@/lib/service-dsa-strategy";
import {
  looksLikeSqlDatabaseQuestion,
  looksLikeSqlThreadContinuation,
  sqlAnswerNeedsQueryFence,
} from "@/lib/sql-database-round";

export type SolveSource = "voice" | "screenshot" | "text";

export type StreamModelConfig = {
  model: string;
  fastModel: string;
  nanoModel: string;
  solModel?: string;
  lunaModel?: string;
};

export type SolveRoutingInput = {
  mode?: InterviewModeId | string;
  source?: SolveSource;
  imageBase64?: string;
  /** Multi Screenshot Mode — 2+ ordered frames of one question. */
  imageBase64s?: string[];
  questionText?: string;
  conversationContext?: string;
  extraContext?: string;
  interactiveHandsOn?: boolean;
  /** Settings → Company Type — DSA model tiering (product vs service). */
  companyType?: "product" | "service";
};

function looksLikeSystemDesignNarrative(q: string): boolean {
  if (looksLikeCodingDsaQuestion(q)) return false;
  if (
    /\b(suppose|imagine|your team needs|you need to build|you're building)\b/i.test(q) &&
    /\b(system design|architect|architecture|at scale|real[- ]time|distributed)\b/i.test(q)
  ) {
    return true;
  }
  if (
    /\b(suppose|imagine)\b/i.test(q) &&
    /\b(million|billions?)\b/i.test(q) &&
    /\b(users|requests|messages|notifications|devices|mobile)\b/i.test(q) &&
    /\b(how would you approach|design|architect|build)\b/i.test(q)
  ) {
    return true;
  }
  return false;
}

/**
 * Concept / comparison / "how does X work" — not greenfield HLD even when the topic
 * mentions microservices, load balancers, etc. ("Design Uber at scale" stays HLD).
 */
function looksLikeConceptualTechnicalAsk(q: string): boolean {
  if (looksLikeSystemDesignNarrative(q)) return false;
  if (
    /\bdesign (?:a |an |the )(?:system|platform|service|notification|messaging|video|url|rate limiter|distributed|cache|feed|storage)\b/i.test(
      q,
    )
  ) {
    return false;
  }
  if (/\barchitect (?:a |the )\b/i.test(q)) return false;
  if (/\b(system design|high[- ]level design|\bhld\b)\b/i.test(q)) return false;
  if (/\b(at scale|millions of users|billions? of|capacity estimat|global scale)\b/i.test(q)) {
    return false;
  }
  return /^(?:what is|what are|how does|how do|explain|describe|(?:can|could)\s+you\s+(?:explain|describe)|what happens when|difference between|compare(?: and contrast)?|tell me about(?! (?:your|a time))\b|when would you use|why is|why are)\b/i.test(
    q,
  );
}

/** HLD scale/distributed cues — keep scale-first prompts in HLD rather than LLD. */
const HLD_SCALE_CUE_RE =
  /\b(high[- ]level design|\bhld\b|system design|at scale|millions of|billions? of|global scale|multi[- ]region|sharding|load balancer|\bcdn\b|\bqps\b|\brps\b|throughput|distributed (?:system|architecture|cache|queue|rate limiter|lock service)|microservices?|capacity estimat)\b/i;

/** Explicit OOP / machine-coding / class-design cues that mark ANY domain as LLD. */
const EXPLICIT_LLD_CUE_RE =
  /\b(\blld\b|low[- ]level (?:design|object|class|architecture|model\w*)|machine cod(?:ing)?|object[- ]oriented design|\bood\b|class diagram|object design|object model(?:ling|ing)?|class design|design (?:the )?classes|oop design|domain model(?:ling|ing)?|in[- ]memory (?:cache|store|db|file system|queue|database|rate limiter|pub[- ]?sub|broker))\b/i;

/**
 * Inherently object-oriented / machine-coding problem archetypes (when not framed
 * as distributed HLD at scale). Works alongside structural OOP cues above so
 * unseen LLD domains also route dynamically.
 */
const UNIVERSAL_LLD_DOMAIN_RE =
  /\b(parking lot|elevator(?:\s+(?:system|control|controller))?|splitwise|expense shar(?:ing|er)|snake and ladder|chess(?:\s+game)?|tic[- ]?tac[- ]?toe|bookmyshow|movie ticket(?:ing)?|food ordering|restaurant (?:management|ordering|reservation)|inventory management|vending machine|atm(?:\s+machine)?|hotel booking|library management|task scheduler|logging framework|file system|lru cache|lfu cache|car rental|coffee machine|deck of cards|blackjack|cricket scoreboard|coupon (?:engine|system)|auction system)\b/i;

/** Structural OOP cues combined with a design/model/build verb for ANY unseen LLD domain. */
const UNSEEN_LLD_OOP_CUE_RE =
  /\b(class(?:es)?|entit(?:y|ies)|interface(?:s)?|enum(?:s)?|object[- ]oriented|\boop\b|object model|low[- ]level|state machine|state transitions?|design pattern(?:s)?|solid\b|in[- ]memory|thread[- ]?safe|method signatures?|pluggable|channel abstraction|eviction polic|move validation|seat (?:selection|locking)|expense splitting|balance settlement|temporary locking|time windows?)\b/i;

/**
 * Machine-coding / class-design problem prompt — NOT an OOP/SOLID/patterns lecture.
 * LLD routing must not fire on topic keywords alone (e.g. "SOLID") in a concept ask.
 */
export function looksLikeGreenfieldLldDesignAsk(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  // "Where did you create the class and interface in your project?" is a past
  // implementation, not a greenfield class-design prompt.
  if (
    /\b(?:in your projects?|did you implement|have you implemented|where did you (?:create|register|define))\b/i.test(
      q,
    ) &&
    !/\b(?:design (?:a|an|the)|low[- ]level|machine coding|class diagram)\b/i.test(q)
  ) {
    return false;
  }
  if (EXPLICIT_LLD_CUE_RE.test(q)) return true;
  if (HLD_SCALE_CUE_RE.test(q)) return false;
  if (UNIVERSAL_LLD_DOMAIN_RE.test(q)) {
    // Avoid catching pure concept/history trivia ("What is an ATM?").
    if (/^(?:what is|what are|define|who invented)\b/i.test(q) && !/\b(design|model|class|lld|implement)\b/i.test(q)) {
      return false;
    }
    return true;
  }
  // Universal dynamic detection for ANY unseen LLD problem framed with design/model/build + OOP cues
  if (
    /\b(design|model|build|architect|create|implement)\s+(?:a|an|the)\s+[\w\s-]{2,60}/i.test(q) &&
    UNSEEN_LLD_OOP_CUE_RE.test(q)
  ) {
    return true;
  }
  return false;
}

/** Past production work the candidate already shipped — not a greenfield HLD prompt. */
function looksLikeOwnShippedWorkAsk(q: string): boolean {
  if (/\bhow would you\b/i.test(q)) return false;
  return (
    /\b(?:you designed and deployed|describe your role|production workflow)\b/i.test(q) &&
    /\b(?:microservice|serverless|deployed|workflow)\b/i.test(q)
  );
}

/** HLD / system design at scale — detected from question text only. */
export function looksLikeSystemDesignQuestion(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (looksLikeLldQuestion(q)) return false;
  if (looksLikeSystemDesignNarrative(q)) return true;
  if (looksLikeConceptualTechnicalAsk(q)) return false;
  // "Walk me through a time you designed and deployed those microservices, and your role"
  // is the candidate's own production work, not a new HLD.
  if (looksLikeOwnShippedWorkAsk(q)) return false;
  return /\b(system design|high[- ]level design|\bhld\b|architect (?:a |the )?system|design (?:a |the )?(?:system|platform|service|notification|messaging|video|ride[- ]?hail|cache|feed|storage)|url shortener|rate limiter|news feed|chat (?:app|system|like)|whatsapp|youtube|instagram|uber|lyft|distributed cache|notification service|distributed|microservices?|sharding|replication|load balancer|\bqps\b|throughput|millions of users|billions? of (?:requests|messages|videos|photos)|global scale|multi[- ]region|data model at scale|capacity estimat)\b/i.test(
    q,
  );
}

function looksLikeLldNarrative(q: string): boolean {
  if (looksLikeCodingDsaQuestion(q)) return false;
  if (looksLikeSystemDesignNarrative(q)) return false;
  if (HLD_SCALE_CUE_RE.test(q)) return false;
  if (
    /\b(suppose|imagine|you're asked|you are asked)\b/i.test(q) &&
    /\b(class design|object design|design the classes|entities|main operations|low[- ]level|object[- ]oriented|state transitions?)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  return (
    /\b(how would you (?:model|structure|design)|walk me through)\b/i.test(q) &&
    /\b(classes and (?:interfaces|relationships)|object[- ]oriented design|low[- ]level design|domain model)\b/i.test(
      q,
    )
  );
}

/** LLD / machine coding / object design (not LeetCode-style DSA). */
export function looksLikeLldQuestion(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (looksLikeCodingDsaQuestion(q)) return false;
  // Concept / FAQ explainers (SOLID, patterns, OOP pillars) → technical, not phased LLD.
  if (looksLikeConceptualTechnicalAsk(q) && !looksLikeGreenfieldLldDesignAsk(q)) {
    return false;
  }
  if (looksLikeLldNarrative(q)) return true;
  return looksLikeGreenfieldLldDesignAsk(q);
}

/**
 * Generic (non-whitelist) signals so unseen wording still routes sensibly.
 * A question addressed to the candidate ("you / your") about a personal or
 * soft-skill topic is HR / behavioral — never a technical definition.
 */
const SECOND_PERSON_RE = /\b(you|your|yourself|you're|you've|you'd|yours)\b/i;
/** Technical vocabulary — keeps "how do you handle conflict in Git?" out of the soft-skill rule. */
const TECH_WORD_RE =
  /\b(git|merge|database|sql|nosql|api|apis|java|python|javascript|typescript|node|react|docker|kubernetes|thread|threads|memory|cache|caching|index|server|code|coding|bug|class|function|query|network|http|https|aws|azure|cloud|deploy|deployment|exception|async|lock|deadlock|race condition|rest|graphql|linux|kernel|compiler|algorithm|framework|library|microservices?|technical|backend|production|performance|migration|authentication|authorization|stack|redis|jwt|oop|solid|testing|monitoring|transaction|pagination|idempoten)\b/i;
const SOFT_BEHAVIORAL_TOPIC_RE =
  /\b(criticism|feedback|stress\w*|pressure|conflicts?|disagree\w*|deadlines?|mistakes?|failures?|setbacks?|time management|manage (?:your )?time|prioriti[sz]\w*|ambigu\w*|multitask\w*|balanc\w*|adapt to|difficult (?:people|colleagues?|coworkers?|situations?|customers?|stakeholders?))\b/i;
const PERSONAL_TOPIC_RE =
  /\b(motivat\w*|work style|working style|work environment|colleagues?|co-?workers?|hobbies|hobby|free time|weakness\w*|strengths?|proud|passion\w*|values|culture|personality|describe you|say about you|different from|stand out|ideal (?:manager|boss|job|role|team)|previous (?:manager|boss|employer)|last (?:job|company|manager|employer)|stay(?:ing)? (?:updated|current)|keep(?:ing)? up with|learn\w*|night shifts?|shifts?|time ?zone|contract (?:role|position|basis)|remote|work from (?:home|office)|hybrid|salary|offers?|resume|\bcv\b|career|goals?|achievement\w*|accomplish\w*|biggest (?:challenge|regret)|most challenging)\b/i;
const YES_NO_PERSONAL_RE = /^(?:do|are|can|could|would|will|have|did|were|is)\s+you\b/i;
const NOT_PERSONAL_ASK_RE =
  /^(?:can|could|would|do)\s+you\s+(?:explain|tell me how|describe how|walk me through (?:how|the)|know how|show|write|implement|code|solve)\b/i;
/** Questions that must NOT attach the resume (nothing personal to ground). */
const NO_RESUME_RE =
  /\b(?:questions? (?:for|about) (?:us|me|the (?:team|role|company|interviewer))|anything (?:else )?(?:you(?:'d| would) like )?to ask|what do you know about (?:our|the|us)|know about (?:our|the) company)\b/i;

function looksLikeSoftBehavioralAsk(q: string): boolean {
  return SECOND_PERSON_RE.test(q) && SOFT_BEHAVIORAL_TOPIC_RE.test(q) && !TECH_WORD_RE.test(q);
}

function looksLikePersonalScreeningAsk(q: string): boolean {
  if (!SECOND_PERSON_RE.test(q) || TECH_WORD_RE.test(q)) return false;
  if (NOT_PERSONAL_ASK_RE.test(q)) return false;
  if (PERSONAL_TOPIC_RE.test(q)) return true;
  return YES_NO_PERSONAL_RE.test(q) && q.length <= 140;
}

/**
 * Product-level questions about the candidate's own product: users, the
 * customer problem, requirements, feature choices, roadmap, and outcomes.
 * STAR stories ("tell me about a time") stay behavioral. Coding, SQL, and
 * greenfield design stay in their own rounds.
 */
export function looksLikeProductFocusedProjectAsk(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (
    /\b(tell me about a time|describe a time|give me an example|describe a situation|describe a project|tell me about a project|tell me about a successful|what professional achievement|why should we hire|notice period|expected salary|\bctc\b)\b/i.test(
      q,
    )
  ) {
    return false;
  }
  if (
    /\b(sql query|leetcode|write a function|implement (?:a |the )?(?:function|api|endpoint)|design a scalable|architecture of|optimize (?:the |a )?database|system design)\b/i.test(
      q,
    )
  ) {
    return false;
  }
  return (
    /\b(?:this|the|your|our)\s+product\b/i.test(q) ||
    /\bproduct\s+(?:you|i|we)\s+(?:worked|built|owned|shipped|improved)\b/i.test(q) ||
    /\b(?:primary|target)\s+users\b/i.test(q) ||
    /\bproblems users were facing\b/i.test(q) ||
    /\bproduct\s+(?:requirements?|features?|decisions?|roadmap|vision|objectives?|releases?|improvements?|areas?|modules?|outcomes?)\b/i.test(q) ||
    /\b(?:feature|capability)\b.{0,48}\bdepriorit/i.test(q) ||
    /\binitial\s+(?:product\s+)?release\b/i.test(q) ||
    /\buser-facing workflows?\b/i.test(q) ||
    /\bcustomer job\b/i.test(q) ||
    /\bexisting alternatives\b/i.test(q) ||
    /\brequested feature\b/i.test(q) ||
    /\bwritten requirement\b/i.test(q) ||
    /\bimprove this product\b/i.test(q)
  );
}

/** Same-product follow-up ("those features", "that product decision") on an open project thread. */
export function looksLikeProductThreadFollowUp(question: string): boolean {
  const q = question.trim();
  if (!q || q.length > 220) return false;
  if (
    /\b(tell me about a time|describe a time|describe a situation|give me an example|lead a team|motivate (?:your|the) team|notice period|salary|\bctc\b)\b/i.test(
      q,
    )
  ) {
    return false;
  }
  return /\b(?:those|that|this|the same)\s+(?:product\s+)?(?:features?|decisions?|users?|user needs|customers?|requests?|releases?|requirements?|roadmap|outcomes?|workflows?)\b/i.test(
    q,
  );
}

/**
 * Hiring-manager product judgment: how this person would understand a product,
 * connect their work to a business reason, and decide inside their own scope.
 * A walkthrough of the product they already shipped stays a project deep dive.
 * Past STAR stories stay behavioral. Team commitments stay leadership.
 */
export function looksLikeHiringManagerProductQuestion(question: string): boolean {
  const q = question.trim();
  if (!q || isTechnicalInterviewQuestion(q)) return false;
  if (
    /\b(tell me about a time|describe a (?:time|situation)|give me an example|tell me about a project)\b/i.test(
      q,
    )
  ) {
    return false;
  }
  if (
    /\b(this product|the product you|your current product|user-facing workflows?|product areas or features|product roadmap|written requirement|improve this product|customer job|existing alternatives|initial (?:product )?release|primary users|problems users were facing|feature that was depriorit)\b/i.test(
      q,
    )
  ) {
    return false;
  }
  return (
    /\bhow do you work out what a product is for\b/i.test(q) ||
    /\bwhich business objective your work is supposed to move\b/i.test(q) ||
    /\bproduct outcome and a business reason\b/i.test(q) ||
    /\bproduct result is yours to carry\b/i.test(q) ||
    /\bnobody has ranked the user needs\b/i.test(q) ||
    /\bopens a new business opportunity\b/i.test(q) ||
    /\bproduct trade-off\b/i.test(q) ||
    /\balign product, business, and delivery interests\b/i.test(q) ||
    /\bcustomer feedback reaches you through someone else\b/i.test(q) ||
    /\bproduct goal, the delivery expectation, and the people available\b/i.test(q) ||
    /\bproduct result misses what users needed\b/i.test(q)
  );
}

/** Resume / experience project walkthrough (not greenfield design prompts). */
export function looksLikeProjectDeepDive(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (looksLikeHiringManagerProductQuestion(q)) return false;
  if (/^(tell me about yourself|introduce yourself)\b/i.test(q)) return false;
  if (looksLikeProductFocusedProjectAsk(q)) return true;
  // "Tell me about Docker" is a concept ask, not a walkthrough of the candidate's own project.
  if (
    /^tell me (?:more )?about\s+(?!you\b|your\b|yourself|a\s+time|the\s+(?:project|system|work|time)|that\b|this\b|it\b|what\b|how\b)[\w+#./\- ]{1,40}[.?]?$/i.test(
      q,
    ) &&
    !/\b(project|work|role|experience|team|company|job|career|background)\b/i.test(q)
  ) {
    return false;
  }
  // Resume/CV walkthrough and current-role-and-responsibilities are HR screening, not a project deep dive.
  if (/\bwalk me through (?:your )?(?:resume|cv)\b/i.test(q)) return false;
  if (
    /\b(current (?:role|job|position)|your responsibilities)\b/i.test(q) &&
    !/\b(project|architecture|system|microservice)\b/i.test(q)
  )
    return false;
  if (/\b(tell me about a time|describe a time|give me an example)\b/i.test(q)) return false;
  if (looksLikeCodingDsaQuestion(q)) return false;
  if (looksLikeSystemDesignQuestion(q)) return false;
  if (looksLikeLldQuestion(q)) return false;
  if (
    /^how would you (?:debug|troubleshoot|investigate|monitor|deploy)\b/i.test(q) &&
    !/\b(your|our|project|system you|application you)\b/i.test(q)
  ) {
    return false;
  }
  if (
    /\b(most challenging|hardest)\b.*\b(technical|engineering|production|system|bug|performance)\b/i.test(
      q,
    ) ||
    /\bwhy did you choose\b.*\b(your|current|the)\b.*\b(stack|technology|tech stack|framework|database|tools?)\b/i.test(
      q,
    ) ||
    /\bhow did you (?:improve|optimize|speed up)\b.*\b(application|api|system|performance|latency)\b/i.test(
      q,
    ) ||
    /\bexplain the architecture of your (?:current )?project\b/i.test(q) ||
    // Voice STT often drops "of your current project" — still a resume walkthrough ask.
    /\bexplain the architecture\b/i.test(q) ||
    /\bwhat technical decision\b.*\b(rebuild|redo|change|different)\b/i.test(q)
  ) {
    return true;
  }
  if (
    /\b(?:you|your)\b/i.test(q) &&
    /\b(?:workflow you (?:worked|owned)|personally own(?:ed)? end to end|owned end to end|life[- ]?cycle module|designed and deployed|design choice|that retry|retry behavior|signals or metrics|from scratch|pushed back|edge case or scenario|scope or impact|what architecture did you use|file structure of the project|both projects|how many members|roles and responsibilities)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\b(walk me through\b|explain (?:your )?(?:project|architecture|system)|tell me (?:about|more about)\b|technical deep dive|deep dive into|project (?:architecture|overview)|your (?:role|contribution|ownership)|what part did you (?:own|build|design)|how did you (?:scale|optimize|architect)|challenging (?:part|problem)|technical decision|trade[- ]off|biggest impact|what would you redo)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\bproduction (?:issue|outage|incident)\b/i.test(q) &&
    /\b(your|you|project|system you|in your)\b/i.test(q)
  ) {
    return true;
  }
  if (
    /\bhow do you handle\b.*\b(failures?|migrations?|authentication|authorization)\b.*\b(your|project|application|system)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  return (
    questionNeedsResume(q) &&
    /\b(project|architecture|microservice|service you|feature you|system you|your team built)\b/i.test(q)
  );
}

/**
 * Asks about the candidate's own work that no round detector flags as personal
 * (they fall through to "general" / technical). Without the CV the model can only
 * answer "I do not have the project details" — so the resume must reach it.
 * Grounding only: this does NOT change round detection.
 */
const PERSONAL_WORK_ASK_RE = new RegExp(
  [
    String.raw`\b(?:what|which)\s+(?:technolog\w*|tools?|tech stack|stack|languages?|frameworks?)\s+(?:do|did|have)\s+you\s+(?:work|use|worked|used)\b`,
    String.raw`\byour\s+(?:most\s+)?(?:significant|biggest|key|main|major)\s+(?:contributions?|impact)\b`,
    String.raw`\bcontributions?\s+to\s+(?:the|your)\s+project\b`,
    String.raw`\b(?:complex|challenging|difficult|hard)\s+(?:technical\s+)?problems?\s+(?:that\s+)?you\s+(?:solved|faced|handled|worked on)\b`,
    String.raw`\b(?:business\s+)?impact\s+(?:have\s+)?you(?:'ve)?\s+(?:delivered|made|had|created|driven)\b`,
    String.raw`\bimpact\s+of\s+your\s+(?:technical\s+)?work\b`,
    String.raw`\bmeasure\s+(?:the\s+)?success\s+of\s+your\s+(?:work|projects?)\b`,
    String.raw`\barea\s+(?:you\s+are|you're)\s+(?:actively\s+)?(?:improving|working on)\b`,
    String.raw`\bdifferentiates?\s+you\b|\bsets?\s+you\s+apart\b`,
    String.raw`\bperform\s+at\s+your\s+best\b`,
    String.raw`\bcomfortable\s+participating\s+in\s+client\b`,
    String.raw`\bhow\s+do\s+you\s+(?:ensure|handle|manage|improve)\b.{0,60}\bin\s+your\s+(?:application|project|service|system|codebase)\b`,
  ].join("|"),
  "i",
);

/** HR, project walkthrough, behavioral — answers must come from resume when available. */
export function shouldGroundAnswerInResume(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  // Asking the interviewer questions / company knowledge: no personal fact to ground.
  if (NO_RESUME_RE.test(q)) return false;
  if (questionNeedsResume(q) || looksLikeProjectDeepDive(q)) return true;
  if (PERSONAL_WORK_ASK_RE.test(q)) return true;
  if (
    /\bhave you (?:ever )?(?:used|implemented|created|written|built)\b/i.test(q) &&
    /\bprojects?\b/i.test(q)
  ) {
    return true;
  }
  // "How have you used caching in your application?" — personal claims need the CV.
  if (looksLikePracticalExperienceQuestion(q)) return true;
  // Generic rule: any personal round (HR, behavioral, leadership, client, hiring manager)
  // is about the candidate, so the CV must reach the model even for unseen wording.
  return RESUME_GROUNDED_ROUNDS.has(detectSolveInterviewRound(q));
}

const RESUME_GROUNDED_ROUNDS: ReadonlySet<SolveInterviewRound> = new Set([
  "hr_screening",
  "behavioral",
  "leadership",
  "client",
  "hiring_manager",
]);

function isTechnicalInterviewQuestion(question: string): boolean {
  return (
    looksLikeCodingDsaQuestion(question) ||
    looksLikeSystemDesignQuestion(question) ||
    looksLikeLldQuestion(question)
  );
}

/** Hiring manager / final — role fit, scope, impact (not generic HR intro). */
export function looksLikeHiringManagerQuestion(question: string): boolean {
  const q = question.trim();
  if (!q || isTechnicalInterviewQuestion(q)) return false;
  if (/^(tell me about yourself|introduce yourself)\b/i.test(q)) return false;
  if (looksLikeHiringManagerProductQuestion(q)) return true;
  return /\b(hiring manager|final round|bar raiser|why should we hire you|where do you see this role|what makes you (?:different|unique|special)|stand out from|different from (?:the )?other candidates|what (?:can|do|would) you bring|what value (?:can|will|would) you|what would you (?:improve|change) (?:about|in) (?:our|this|the)|biggest risk (?:you see )?in this role|why you(?:'re| are) a good fit|good fit for (?:this|the) role|expectations for this role|first (?:30|60|90|three months)|30[- ]60[- ]90|what would you do in your first|joining (?:us|the team)|why this role\b|why (?:our|this) (?:team|position)|career goals.*(?:role|position)|where do you see yourself in|how does this role fit|what are you looking for in your next role|(?:do you have|any|got) (?:any )?questions (?:for|about) (?:us|me|the (?:team|role|company|interviewer))|questions for (?:us|me|the interviewer)|anything (?:else )?(?:you(?:'d| would) like )?to ask (?:us|me))\b/i.test(
    q,
  );
}

/** Client-round FAQ shapes (communication, requirements, delivery, escalation, scenarios). */
const CLIENT_ROUND_FAQ_RE =
  /\b(?:client|customer|partner|consulting|business stakeholder|non[- ]technical stakeholder|executive sponsor|vendor|statement of work|\bSOW\b|account manager)\b|\b(?:unclear|incomplete|changing|changed)\s+requirements?\b|\bclarif(?:y|ying)\s+requirements?\b|\b(?:explain|describe).{0,40}\bnon[- ]technical\b|\bdisagrees?\s+with\s+(?:your|the)\s+(?:proposed\s+)?solution\b|\bexpectations?\s+were\s+technically\s+infeasible\b|\btight\s+deadlines?\b|\bdelivery\s+date\s+(?:is\s+)?at\s+risk\b|\bcommitted\s+delivery\b|\bcommunicate\s+project\s+delays?\b|\bacceptance\s+criteria\b|\bunhappy\s+client\b|\bclient\s+escalation\b|\bclient\s+blamed\b|\bdisagreements?\s+between\s+(?:your\s+)?team\s+and\s+the\s+client\b|\bshortcut.{0,30}\b(?:quality|compromise)\b|\bcoordinate\s+with\s+(?:QA|product)\b|\bcommunicate\s+project\s+progress\b|\bfeedback\s+from\s+(?:a\s+)?client\b|\bclient\s+meetings?\b|\bparticipating\s+in\s+client\b|\bownership\s+of\s+an\s+issue\s+until\s+resolution\b|\bcritical\s+production\s+bug.{0,40}\bbefore\s+(?:a\s+)?release\b|\bfeature.{0,40}conflicts?\s+with\s+(?:the\s+)?(?:existing\s+)?architecture\b|\bestimate\s+before\s+(?:all\s+)?requirements?\s+(?:are\s+)?clear\b|\bdelivered\s+in\s+two\s+days\b|\bdoes\s+not\s+meet\s+(?:the\s+)?client'?s?\s+expectations\b|\bthe\s+client\s+(?:reports?|requests?|asks?|wants)\b|\bpromised\s+the\s+client\b|\bunrealistic\s+(?:deadline|timeline)\b|\bdeliverable\s+to\s+the\s+client\b|\bcan\s+you\s+deliver\s+(?:this|the|it)\b|\bdeliver\s+(?:this|the)\s+(?:feature|module|release|project)\b.{0,30}\bby\b|\bclient\s+expects\b|\bpartner\s+wants\b|\bclient\s+meeting\b|\bprioritize\s+multiple\s+client\s+requests\b/i;

/** Client / consulting — business + delivery + stakeholder communication. */
export function looksLikeClientRoundQuestion(question: string): boolean {
  const q = question.trim();
  if (!q || isTechnicalInterviewQuestion(q)) return false;
  if (looksLikeHiringManagerQuestion(q)) return false;
  // "the client, the server, or the backend" is an API debug split, not a client meeting.
  if (
    /\bclient\b/i.test(q) &&
    /\b(?:server|backend|frontend|browser|rest|api)\b/i.test(q) &&
    /\b(?:debug|auth\w*|request|response|token|http)\b/i.test(q)
  ) {
    return false;
  }
  return CLIENT_ROUND_FAQ_RE.test(q);
}

/** Leadership / managerial — people, influence, execution (not pure STAR without leadership angle). */
export function looksLikeLeadershipQuestion(question: string): boolean {
  const q = question.trim();
  if (!q || isTechnicalInterviewQuestion(q)) return false;
  // "Are you comfortable working with cross-functional teams?" is an HR fit check, not a leadership narrative.
  if (/\bare you comfortable\b/i.test(q)) return false;
  if (looksLikeHiringManagerQuestion(q) || looksLikeClientRoundQuestion(q)) return false;
  return /\b(leadership|lead a team|led a team|managed a team|managerial|as a (?:manager|lead)|people management|direct reports|mentor(ed|ing)?|stakeholder|cross[- ]functional|prioritiz(e|ing)|conflict with (?:a )?(?:peer|manager|team|teammate|stakeholder)|influence (?:without|the)?|align (?:the )?team|delivery pressure|unpopular decision|push back on|say no to|difficult stakeholder|team conflict|priorities conflict)\b/i.test(
    q,
  );
}

/** Recruiter / HR screening — intro, career, logistics (not HM final, not project architecture walkthrough). */
export function looksLikeHrScreeningQuestion(question: string): boolean {
  const q = question.trim();
  if (!q || isTechnicalInterviewQuestion(q)) return false;
  if (looksLikeProjectDeepDive(q)) return false;
  if (looksLikeHiringManagerQuestion(q) || looksLikeClientRoundQuestion(q)) return false;
  if (looksLikeLeadershipQuestion(q) || looksLikeBehavioralQuestion(q)) return false;
  if (/^(tell me about yourself|introduce yourself)\b/i.test(q)) return true;
  if (
    /\b(notice period|expected salary|salary expectation|\bctc\b|current (?:\/|or )?expected|relocat|willing to relocate|interview availability|joining date|date of joining|how soon can you (?:join|start)|competing offers?|why (?:are you )?(?:leaving|looking|switching)|why do you want to (?:leave|join)|career goals?|where do you see yourself|walk me through (?:your )?(?:resume|cv|career|background|experience)|next opportunity|what (?:type|kind) of work environment|work environment (?:do you )?prefer|expectations? from (?:your|the|a) manager|are you comfortable working|is there anything else)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (
    questionNeedsResume(q) &&
    !/\b(tell me about a time|describe a time|project architecture|deep dive|microservice|production (?:issue|outage))\b/i.test(
      q,
    )
  ) {
    return true;
  }
  // Generic: personal / preference / availability ask addressed to the candidate.
  if (looksLikePersonalScreeningAsk(q)) return true;
  if (/\b(?:what do you know about (?:our|the) company|know about (?:our|the) company|about us)\b/i.test(q) && /\b(you|your)\b/i.test(q))
    return true;
  return false;
}

/** Technical screening — concepts, fundamentals, comparisons (not DSA solve, not HLD/LLD greenfield). */
export function looksLikeTechnicalScreeningQuestion(question: string): boolean {
  const q = question.trim();
  if (!q || isTechnicalInterviewQuestion(q)) return false;
  if (looksLikeProjectDeepDive(q)) return false;
  if (
    looksLikeHiringManagerQuestion(q) ||
    looksLikeClientRoundQuestion(q) ||
    looksLikeLeadershipQuestion(q) ||
    looksLikeBehavioralQuestion(q) ||
    looksLikeHrScreeningQuestion(q)
  ) {
    return false;
  }
  if (
    /^(what is|what are|define|explain|describe how|how does|how do|why is|why are|when (?:would|should) (?:you|we)|difference between|compare and contrast|compare|contrast|pros and cons|advantages and disadvantages|tell me about (?!you)|what (?:happens|would happen)|which (?:is|are|one) (?:better|faster|best|preferred|more)|(?:is|are|does|do|can|should|will) (?!you\b|your\b|we\b|i\b|there\b|the (?:role|position|company|team|job|salary|office))(?=\w))/i.test(
      q,
    )
  ) {
    return true;
  }
  if (/\bvs\.?\b/i.test(q) && q.length <= 120 && !looksLikeCodingDsaQuestion(q)) {
    return true;
  }
  if (
    /\b(trade[- ]offs?|limitations?|benefits?|drawbacks?|use cases?|under the hood|internals of|how .* works)\b/i.test(
      q,
    ) &&
    q.length <= 220
  ) {
    return true;
  }
  if (
    /\bhow would you (?:secure|implement|handle|optimize|debug|test|retry|validate|deploy|migrate|design|investigate|prevent|troubleshoot)\b/i.test(
      q,
    ) &&
    !looksLikeCodingDsaQuestion(q) &&
    !looksLikeSystemDesignQuestion(q) &&
    !looksLikeLldQuestion(q)
  ) {
    return true;
  }
  if (
    /\bhow do you (?:identify|mock|monitor|deploy|manage)\b/i.test(q) &&
    !looksLikeCodingDsaQuestion(q) &&
    !looksLikeProjectDeepDive(q)
  ) {
    return true;
  }
  if (
    /\b(write|show|give)\b.*\b(sql|query)\b/i.test(q) ||
    /\bsql query\b/i.test(q)
  ) {
    return true;
  }
  if (/\bhow did you implement\b/i.test(q) && /\b(?:project|class|interface|register)\b/i.test(q)) {
    return true;
  }
  if (/^(?:so\s+|and\s+|ok(?:ay)?\s+)?why (?:do we|we) use\b/i.test(q) && !/\b(?:your project|you personally)\b/i.test(q)) {
    return true;
  }
  if (
    /\b(?:what steps|what can you do|what could you change)\b/i.test(q) &&
    /\b(?:api|server|code|performance|response)\b/i.test(q)
  ) {
    return true;
  }
  if (/\bapi\b/i.test(q) && /\b(?:slow|performance|response time|secure|security)\b/i.test(q)) {
    return true;
  }
  if (/\b(?:restful api|api design|design a rest)\b/i.test(q)) return true;
  if (/\bkafka\b/i.test(q) && /\b(?:pattern|processing|transaction)\b/i.test(q)) return true;
  if (
    /\b(?:improv\w*|refactor\w*)\b/i.test(q) &&
    /\b(?:caching|backend|\.net|angular|legacy|application)\b/i.test(q) &&
    !/\bhow did you\b/i.test(q)
  ) {
    return true;
  }
  if (/\boptimi[sz]e\b/i.test(q) && /\b(?:in-memory|transformation|persistence)\b/i.test(q)) {
    return true;
  }
  if (/\bdebug(?:ging)?\b/i.test(q) && /\b(?:auth\w*|api|server)\b/i.test(q)) return true;
  if (/\bmulti[- ]tenant\b/i.test(q) && /\b(?:api|isolation|saas)\b/i.test(q)) return true;
  return false;
}

/**
 * Classic past-experience / STAR interviewer wording. These route to behavioral even
 * when leadership, client, or project keywords also match (mentoring, stakeholder,
 * impact, complexity, etc.).
 */
export function looksLikeStarBehavioralExperienceAsk(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (/^(tell me about yourself|introduce yourself)\b/i.test(q)) return false;
  // Product questions name the product, its users, or a feature decision.
  // They are not a renamed STAR story.
  if (looksLikeProductFocusedProjectAsk(q)) return false;
  const star =
    /\b(tell me about a time|tell me about a (?:situation|project|complex problem|professional|new skill|successful(?:\s+team)?\s+project)|describe a (?:time|situation|disagreement|project|problem)|describe how you handled|describe your (?:most )?meaningful contribution|give me an example|when did you|have you ever|how did you handle|what is the biggest|what is your (?:biggest|greatest|most)|what professional achievement)\b/i.test(
      q,
    );
  if (!star) return false;
  // Do not steal HM-only closers; STAR past-experience wording still wins over leadership/client.
  if (looksLikeHiringManagerQuestion(q) && !/\b(tell me about|describe a|give me an example)\b/i.test(q)) {
    return false;
  }
  // "How did you handle conflict with a stakeholder?" is leadership; STAR "tell/describe…" still wins.
  if (
    looksLikeLeadershipQuestion(q) &&
    !/\b(tell me about a time|tell me about a|describe a time|describe a|give me an example)\b/i.test(q)
  ) {
    return false;
  }
  // STAR wording wins over DSA keyword false positives (e.g. "complexity of a task").
  if (looksLikeFreshCodingProblemStatement(q) || looksLikeGreenfieldLldDesignAsk(q)) return false;
  if (looksLikeSystemDesignQuestion(q) && /\bdesign (?:a|the)\b/i.test(q)) return false;
  return true;
}

/** Behavioral STAR — experience stories (exclude intro / pure project deep dives). */
export function looksLikeBehavioralQuestion(question: string): boolean {
  const q = question.trim();
  if (!q || isTechnicalInterviewQuestion(q)) return false;
  if (looksLikeProjectDeepDive(q)) return false;
  if (
    looksLikeHiringManagerQuestion(q) ||
    looksLikeClientRoundQuestion(q) ||
    looksLikeLeadershipQuestion(q)
  ) {
    return false;
  }
  if (/^(tell me about yourself|introduce yourself)\b/i.test(q)) return false;
  // Soft-skill ask addressed to the candidate ("How do you handle stress?") — behavioral, not a concept question.
  if (looksLikeSoftBehavioralAsk(q)) return true;
  return /\b(tell me about a time|describe a time|give me an example|situation where|when did you|have you ever|biggest failure|mistake you made|conflict you|difficult coworker|handle(d)? pressure|under a tight deadline|disagreed with|failed to deliver|failed to meet|missed a deadline|proudest moment|learned from|what did you learn|how have you contributed|biggest challenge you|most challenging (?:thing|part|project|situation))\b/i.test(
    q,
  );
}

export function looksLikeDesignQuestion(question: string) {
  if (looksLikeSystemDesignQuestion(question)) return true;
  if (looksLikeLldQuestion(question)) return true;
  return /\b(design|architect|capacity|data model)\b/i.test(question.trim());
}

/**
 * Quality path: screenshot, voice+screenshot, pasted text.
 * Speed path: spoken audio with no image (Ctrl+Enter voice).
 */
/** Spoken / narrative coding asks (not only LeetCode "Given an array…"). */
function looksLikeCodingInterviewProblem(q: string): boolean {
  if (
    /\b(duplicate|duplicates|transaction|idempoten|two sum|subarray|anagram|palindrome)\b/i.test(
      q,
    ) &&
    /\b(list|array|find|detect|identify|check|whether|approach|receive|process|appear|id)\b/i.test(q)
  ) {
    return true;
  }
  if (
    /\bhow would you approach\b/i.test(q) &&
    /\b(problem|duplicate|list|array|find|detect|algorithm|transaction|stream|data structure)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\b(suppose|consider|imagine)\b/i.test(q) &&
    /\b(list|duplicate|find|detect|identify|process|receive|transaction)\b/i.test(q)
  ) {
    return true;
  }
  return false;
}

/** Clear English proceed phrases (STT). Garbled lines use {@link looksLikeCodingProceedSignal} + session context. */
function looksLikeInterviewerProceedUtterance(question: string): boolean {
  const raw = question.trim();
  if (!raw || raw.length > 100) return false;
  const q = raw.toLowerCase();
  if (
    /\b(go ahead|yes go ahead|please go ahead|you can (?:go ahead|proceed)|proceed|please proceed|continue|move on|sounds good|that works|yes please|yeah go ahead|sure go ahead|ok(?:ay)? go ahead|let'?s proceed|you may proceed)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (/^(yes|yeah|yep|ok|okay|sure|please|proceed|continue|go ahead)[\s.!?,]*$/i.test(q)) {
    return true;
  }
  if (/^\s*(yes|ok|okay|sure|yeah|yep)\s*[,.\s-]*(go ahead|proceed|continue)?\s*[.!?]*\s*$/i.test(q)) {
    return true;
  }
  if (raw.length <= 28 && !/\?/.test(raw) && /\b(yes|yep|yeah|ok|okay|sure|go|ahead|proceed)\b/i.test(q)) {
    return true;
  }
  return false;
}

function lastAnswerInContextLooksLikeClarifyOnly(conversationContext: string): boolean {
  const ctx = conversationContext.trim();
  if (!ctx) return false;
  const aMatch = ctx.match(/\nA:\s*([\s\S]*)$/) ?? ctx.match(/^A:\s*([\s\S]*)$/);
  const a = aMatch?.[1]?.trim() ?? "";
  if (!a) return false;
  if (/\b(hash map|hashmap|brute force|O\(|time complexity|space complexity|```|for\s*\(|while\s*\()/i.test(a)) {
    return false;
  }
  return /\?/.test(a) || /\b(confirm|clarify|assume|0-indexed|duplicate|return any)\b/i.test(a);
}

/** A new problem statement, not an answer to the candidate's clarifying questions. */
export function looksLikeFreshCodingProblemStatement(q: string): boolean {
  const trimmed = q.trim();
  // "Given that duplicates are allowed…" is a constraint, not a new prompt.
  if (/^\s*given that\b/i.test(trimmed)) return false;
  if (/^\s*return (?:null|none|-1|false|true|empty)\b/i.test(trimmed)) return false;
  if (
    /^\s*(given|suppose|consider|imagine|write a|implement a|leetcode|find|return|determine|detect|implement|write|compute)\b/i.test(
      trimmed,
    ) &&
    trimmed.length > 70
  ) {
    return true;
  }
  return (
    trimmed.length > 80 &&
    /\bhow would you approach\b/i.test(trimmed) &&
    looksLikeCodingInterviewProblem(trimmed)
  );
}

/** Interviewer reply that supplies constraints or a go-ahead, not a new task. */
function looksLikeCodingConstraintReply(q: string): boolean {
  return /\b(allowed|not allowed|up to|at most|at least|return null|return none|return -1|duplicates? are|can contain|should return|n (?:is|can|<=)|10\^?\d|million|thousand|go ahead|assume)\b/i.test(
    q,
  );
}

/**
 * Active DSA thread + prior turn was clarify-only. The latest line is the interviewer's
 * answer (constraints, yes/go ahead, or any short STT), so the candidate continues.
 * A fresh problem statement does not count.
 */
function looksLikeCodingProceedAfterClarify(
  question: string,
  conversationContext?: string,
): boolean {
  const ctx = conversationContext?.trim();
  if (!ctx) return false;
  if (inferPhasedThreadRoundFromContext(ctx) !== "coding_dsa") return false;
  if (!lastAnswerInContextLooksLikeClarifyOnly(ctx)) return false;
  const q = question.trim();
  if (!q || q.length > 600) return false;
  if (looksLikeFreshCodingProblemStatement(q)) return false;
  if (looksLikeCodingConstraintReply(q)) return true;
  if (looksLikeStandaloneCodingProblem(q)) return false;
  return q.length <= 180;
}

/** English proceed or short post-clarify interviewer line on the same DSA problem (any STT). */
export function looksLikeCodingProceedSignal(
  question: string,
  conversationContext?: string,
): boolean {
  if (looksLikeInterviewerProceedUtterance(question.trim())) return true;
  return looksLikeCodingProceedAfterClarify(question, conversationContext);
}

function isGenericPhasedFollowUpLine(q: string): boolean {
  if (!q || q.length > 120) return false;
  if (looksLikeInterviewerProceedUtterance(q)) return true;
  return /\b(complexity|optimize|edge cases?|what if|why|how would you (?:handle|shard|scale)|implement|write code|show code|dry run|space o|time o|another approach|go ahead|proceed|yes|sure|okay|ok|cache|shard|replicat|failover|add (?:feature|undo|vip)|concurrency|deep dive|trade.?off|component|non[- ]functional|requirements?\s+(?:are|is)|let'?s say|assume|hint|try (?:using|a|with)|have you considered|what about using|invariant|walk me through (?:this|the) example|brute[- ]force|intuition|instead of|dry[- ]?run|trace (?:this|the|it))\b/i.test(
    q,
  );
}

/** Full new HLD prompt (not a mid-thread follow-up line). */
function isNewFullHldPrompt(q: string): boolean {
  if (!looksLikeSystemDesignQuestion(q)) return false;
  return (
    q.length >= 70 ||
    looksLikeSystemDesignNarrative(q) ||
    /\bdesign (?:a |the )?(?:system|platform|url|feed|chat|rate|shortener|notification|video|messaging|cache|storage|service)\b/i.test(
      q,
    )
  );
}

/** Full new LLD prompt (not a mid-thread follow-up line). */
function isNewFullLldPrompt(q: string): boolean {
  if (!looksLikeLldQuestion(q)) return false;
  const trimmed = q.trim();
  // Short follow-ups asking about classes/patterns/implementation of the current design
  // are NOT brand-new LLD problems.
  if (
    /^(?:how would you (?:design|structure) the classes|what classes|which classes|can you implement|implement (?:it|this|that|the)|write (?:the )?code|modify|update|refactor|add support|how do (?:the )?classes)\b/i.test(
      trimmed,
    )
  ) {
    return false;
  }
  if (
    /\b(design|model|build|create|implement)\s+(?:a|an)\s+[a-z0-9][a-z0-9\s-]{2,60}\b/i.test(
      trimmed,
    ) &&
    (EXPLICIT_LLD_CUE_RE.test(trimmed) ||
      UNIVERSAL_LLD_DOMAIN_RE.test(trimmed) ||
      UNSEEN_LLD_OOP_CUE_RE.test(trimmed))
  ) {
    return true;
  }
  return (
    trimmed.length >= 65 ||
    /\b(\blld\b|low[- ]level design|object[- ]oriented design|machine cod)\b/i.test(trimmed) ||
    looksLikeLldNarrative(trimmed)
  );
}

/** Short utterance continuing the same DSA / HLD / LLD problem (not a new full prompt). */
export function looksLikePhasedInterviewFollowUp(question: string): boolean {
  const q = question.trim();
  if (!q || q.length > 120) return false;
  if (looksLikeHldFollowUpUtterance(q)) return true;
  if (looksLikeLldFollowUpUtterance(q)) return true;
  return isGenericPhasedFollowUpLine(q);
}

/**
 * HLD thread continuation — latest line may target sharding, APIs, scale, etc.
 * without repeating "design a URL shortener".
 */
export function looksLikeHldFollowUpUtterance(question: string): boolean {
  const q = question.trim();
  if (!q || q.length > 240) return false;
  if (isNewFullHldPrompt(q)) return false;
  return /\b(shard|sharding|partition|10x|100x|traffic spike|bottleneck|why (?:sql|postgres|mysql|nosql|redis|kafka|cassandra|dynamodb)|choose sql|sql over nosql|nosql over|how would you scale|capacity estim|back[- ]of[- ]the[- ]envelope|users per|requests per|qps|rps|api endpoint|rest api|read path|write path|cache|caching|consistency|availability|latency|durability|replicat|failover|load balanc|cdn|message queue|queue|worker|object storage|database schema|data model|entity|index|hot key|cap theorem|eventual consistency|strong consistency|non[- ]functional|functional req|deep dive|single point|spof|security|authentication|authorization|encrypt|disaster recover|monitor|observability|rate limit|idempoten|trade.?off|summarize|full design|complete design|what if (?:traffic|load|cache|db|database|shard|scale|fail)|multi[- ]region|timeout|retry)\b/i.test(
    q,
  );
}

function inferPhasedThreadRoundFromContext(conversationContext: string): SolveInterviewRound | undefined {
  const round = inferInterviewThreadRoundFromContext(conversationContext);
  if (round === "lld" || round === "system_design" || round === "coding_dsa") return round;
  return undefined;
}

/** Round of the first Q in a prior Q&A thread (any round, not only phased). */
export function inferInterviewThreadRoundFromContext(
  conversationContext: string,
): SolveInterviewRound | undefined {
  const firstQ = conversationContext.match(/^Q:\s*(.+?)(?:\n|$)/m)?.[1]?.trim() || "";
  if (!firstQ) return undefined;
  const round = detectSolveInterviewRound(firstQ);
  return round === "general" ? undefined : round;
}

/**
 * Context-dependent follow-up line ("Why did you choose that?", "What would
 * you do differently there?") — it only makes sense against the prior thread,
 * unlike a standalone question that names its own topic.
 */
export function looksLikeContextDependentFollowUp(question: string): boolean {
  const q = question.trim();
  if (!q || q.length > 240) return false;
  if (/^(and|but|so|also|then|now)\b/i.test(q)) return true;
  if (
    /\b(go deeper|more detail|elaborate|expand on|explain (?:that|this|more)|continue|proceed|what about|how about|why did you|why that|what was your|your role (?:in|there)|you mentioned|you said|earlier|previously|same (?:project|story|system|example)|in that|for that|with that)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (/\b(that|this|it|there)\b/i.test(q) && /\?/.test(q) && q.length <= 180) return true;
  return false;
}

/**
 * LLD thread continuation — the latest line may not repeat the problem name
 * but still targets classes, relationships, patterns, workflows, concurrency,
 * failure handling, edge cases, code, or modifications on the same design.
 */
export function looksLikeLldFollowUpUtterance(question: string): boolean {
  const q = question.trim();
  if (!q || q.length > 260) return false;
  if (isNewFullLldPrompt(q)) return false;
  return /\b(what classes|which classes|classes would you|design (?:the )?classes|core entities|entit(?:y|ies)|enums?|value objects?|attributes?|methods?|method signatures?|operations?|responsibilit|relationships?|association|composition|aggregation|inheritance|interfaces?|abstract class(?:es)?|abstractions?|decoupl|uml|solid|single responsibility|open[- ]closed|liskov|interface segregation|dependency inversion|design patterns?|strateg(?:y|ies)|factory|singleton|observer|state pattern|state machines?|decorator|adapter|builder|command pattern|template method|pricing strateg|eviction polic|allocation|scheduling|vehicle type|different (?:vehicle|spot|pricing|seat|channel|payment|rule|type)|workflows?|end[- ]to[- ]end flow|implement|write (?:the |a |some )?(?:full |complete |working |core )?(?:[a-z+#]{1,14}\s+)?(?:code|implementation|method|class|classes|service|logic)|show (?:me )?(?:the )?(?:[a-z+#]{1,14}\s+)?(?:code|implementation)|runnable code|working code|pseudocode|modify|update (?:the )?(?:code|class|method)|refactor|code review|review (?:this|the|your) (?:code|implementation)|concurr|race condition|deadlock|thread|lock|mutex|atomic|synchron|idempoten|reserve|same (?:spot|seat|room|book|item|elevator|slot)|double[- ]?book|simultaneous|extensib|trade.?offs?|edge cases?|corner cases?|boundary|validation|exceptions?|error handling|partial failure|rollback|retry|retries|timeout|state transitions?|lifecycle|database|persist|test(?:ing)?|recap|full design|complete design)\b/i.test(
    q,
  );
}

/**
 * Short or domain-specific follow-up continuing an active LLD thread
 * ("Yes, cars and bikes.", "Can you implement it?", "How would you prevent
 * two vehicles from getting the same spot?", "What if payment fails?",
 * "Why did you use an interface here?").
 * Never claims a brand-new standalone DSA/HLD/HR/behavioral/concept topic.
 */
export function looksLikeLldThreadContinuation(
  question: string,
  conversationContext?: string,
): boolean {
  const ctx = conversationContext?.trim();
  const q = question.trim();
  if (!ctx || !q || q.length > 280) return false;
  if (inferPhasedThreadRoundFromContext(ctx) !== "lld") return false;
  if (looksLikeFreshCodingProblemStatement(q) || looksLikeStandaloneCodingProblem(q)) return false;
  if (isNewFullHldPrompt(q)) return false;
  if (sqlAnswerNeedsQueryFence(q)) return false;

  // Explicit personal/HR/behavioral switch always leaves the LLD thread,
  // but technical LLD wording like "class responsibilities" / "responsibilities of ElevatorController"
  // must NOT be confused with resume HR "your responsibilities".
  const isPersonalSwitch =
    /^(?:tell me about yourself|introduce yourself)\b/i.test(q) ||
    /\b(notice period|expected salary|\bctc\b|your (?:resume|cv|salary|notice|current role|responsibilities|strengths|weaknesses|career)|why are you leaving|tell me about a time)\b/i.test(
      q,
    ) ||
    (looksLikePersonalOrSoftAsk(q) && !looksLikeLldFollowUpUtterance(q));
  if (isPersonalSwitch) return false;

  // Explicit LLD follow-up vocabulary (all 20 categories)
  if (looksLikeLldFollowUpUtterance(q)) return true;

  // Requirements / scope / domain-modelling follow-ups on an active LLD thread
  if (
    /\b(functional requirements?|non[- ]functional|\bnfrs?\b|actors?|use cases?|business rules?|assumptions?|in scope|out of scope|domain model|object model|state diagram|business logic|sequence of (?:calls|steps|operations)|walk(?: me)? through (?:the )?flow)\b/i.test(
      q,
    )
  ) {
    return true;
  }

  // Clarification reply, constraint confirmation, short imperative feature change, or go-ahead on the active LLD thread
  if (
    q.length <= 200 &&
    /^(?:yes|yeah|yep|yup|no|nope|correct|right|sure|ok|okay|go ahead|proceed|continue|sounds good|that works|assume|let'?s|only|we (?:only |just )?(?:need|want|support)|support|keep it|skip|ignore|no need|add|remove|change|allow|disallow|include|exclude|make|handle)\b/i.test(
      q,
    )
  ) {
    return true;
  }

  // "What if ..." / "How would you handle/prevent/support ..." / "Add support for ..." on this design
  if (
    /\b(what if|what happens if|how would you (?:handle|prevent|avoid|support|model|structure|design|extend|change|deal with|ensure)|how do you (?:handle|prevent|avoid|ensure)|add support for|support (?:new|multiple|different)|why did you (?:use|choose|pick|separate|create)|why not use|can you (?:add|change|update|modify|extend|handle|support|show|walk))\b/i.test(
      q,
    ) &&
    !/\b(tcp|udp|http|https|dns|bgp|osi|garbage collection|virtual memory|cap theorem|acid|b[- ]tree)\b/i.test(
      q,
    )
  ) {
    return true;
  }

  // Context-dependent deictic follow-up ("Can you implement it?", "Why that?", "What about edge cases?")
  if (looksLikeContextDependentFollowUp(q)) {
    return true;
  }

  // Interviewer directly answering the candidate's Turn-1 clarifying questions
  // (e.g. "Multiple copies per book, max 5 active loans per member, late fines."
  // or "Standard 8x8 board, two human players, check/checkmate.") without starting with "Yes".
  if (q.length <= 220 && lastAnswerInContextLooksLikeClarifyOnly(ctx) && !/\?$/.test(q)) {
    return true;
  }

  return false;
}

/**
 * Wording that only makes sense against an existing solution: space/speed asks,
 * input-shape and edge-case probes, references to the code, and "use <technique>".
 * Used only on an active coding thread (see {@link looksLikeCodingThreadFollowUp}).
 */
const CODING_THREAD_FOLLOW_UP_RE = new RegExp(
  [
    String.raw`\b(?:without|no|less|constant|o\(1\))\s+(?:using\s+)?(?:any\s+)?(?:extra\s+|additional\s+|auxiliary\s+)?(?:space|memory)\b`,
    String.raw`\b(?:extra|additional|auxiliary)\s+(?:space|memory)\b`,
    String.raw`\b(?:do|solve|sort|reverse|modify|update|rotate|merge|it|this|that)\b[^.?!]{0,30}\bin[- ]place\b`,
    String.raw`\b(?:faster|more efficient(?:ly)?|better (?:approach|solution|way|complexity|time|space)|(?:another|different|alternative) (?:approach|way|solution))\b`,
    String.raw`\b(?:input|array|string|list|tree|graph|matrix|numbers?|values?)\s+(?:is|are|has|have|contains?)\s+(?:empty|null|sorted|unsorted|negative|zero|duplicates?|large|huge|very large)\b`,
    String.raw`\b(?:empty|null|sorted|unsorted|large|huge)\s+(?:inputs?|arrays?|strings?|lists?|trees?|graphs?|matri(?:x|ces))\b`,
    String.raw`\b(?:negative|duplicate|repeated)\s+(?:numbers?|values?|elements?|integers?|characters?)\b`,
    String.raw`\bno\s+(?:valid\s+)?(?:pair|solution|answer|result|match)\s+(?:exists?|is found|found)\b`,
    String.raw`\b(?:handle|cover)\s+(?:the\s+)?case\b`,
    String.raw`\b(?:overflow|out of bounds|off[- ]by[- ]one|corner cases?|boundary (?:case|condition|value)s?)\b`,
    String.raw`\bline\s+\d+\b`,
    String.raw`\b(?:write|rewrite|code|implement|convert|do|redo|solve)\s+(?:it|this|that|the same|the (?:code|solution))\b`,
    String.raw`\b(?:it|this|that|your (?:code|solution|approach|algorithm|function|logic))\s+(?:handles?|works?|fails?|breaks?|returns?|runs?|scales?)\b`,
    String.raw`\bdoes\s+(?:it|this|that|your (?:code|solution|approach|algorithm|function))\b`,
    String.raw`\b(?:use|using|with|via)\s+(?:a\s+|an\s+|the\s+)?(?:recursion|recursive|iterati\w+|two pointers?|hash ?(?:map|set|table)|stack|queue|heap|sliding window|binary search|sorting|dynamic programming|bfs|dfs|trie)\b`,
  ].join("|"),
  "i",
);

/** Pointer back at the solution on the table ("it", "this", "your code"). */
const CODE_DEICTIC_RE =
  /\b(?:it|this|that|your (?:code|solution|approach|algorithm|function|logic|answer))\b/i;

/** Verbs an interviewer uses about code — keeps "Are you okay with this location?" on the HR round. */
const CODE_ACTION_RE =
  /\b(?:make|do|write|rewrite|solve|run|test|trace|explain|handle|work|fix|change|modify|improve|simplify|shorten|return|print|sort|store|use|avoid|reduce|remove|replace|convert|refactor)\b/i;

/** Personal / soft-skill wording — a short line with these is a new HR or behavioral ask, not a code follow-up. */
function looksLikePersonalOrSoftAsk(q: string): boolean {
  return (
    PERSONAL_TOPIC_RE.test(q) ||
    SOFT_BEHAVIORAL_TOPIC_RE.test(q) ||
    NO_RESUME_RE.test(q) ||
    questionNeedsResume(q)
  );
}

/**
 * Short interviewer line that continues the coding problem already in the thread
 * ("Can you make it faster?", "What happens if the input is empty?", "Now do it in place.").
 * Without this, such lines trip a context-free detector (a "Can you…?" opener reads as
 * HR screening, "What happens…" as a concept question) and the coding thread is lost.
 * Never true without a coding thread, and never for a new problem statement.
 */
export function looksLikeCodingThreadFollowUp(
  question: string,
  conversationContext?: string,
): boolean {
  const ctx = conversationContext?.trim();
  const q = question.trim();
  if (!ctx || !q || q.length > 160) return false;
  if (inferPhasedThreadRoundFromContext(ctx) !== "coding_dsa") return false;
  if (looksLikeFreshCodingProblemStatement(q) || looksLikeStandaloneCodingProblem(q)) return false;
  if (CODING_THREAD_FOLLOW_UP_RE.test(q)) return true;
  if (q.length > 120 || !CODE_DEICTIC_RE.test(q) || looksLikePersonalOrSoftAsk(q)) return false;
  // A bare "Can you / Are you …?" reads as HR screening; require a code verb before claiming it.
  return detectSolveInterviewRound(q) !== "hr_screening" || CODE_ACTION_RE.test(q);
}

/** Use conversation thread when the latest line is an LLD follow-up but not a full new prompt. */
export function resolveEffectiveSolveInterviewRound(
  question: string,
  conversationContext?: string,
): SolveInterviewRound {
  const direct = detectSolveInterviewRound(question);
  const earlyCtx = conversationContext?.trim();
  // On an active DSA thread, a follow-up aimed at the existing problem/code
  // ("why this variable", "can you optimize this", "dry-run this", "what is
  // the invariant") stays coding_dsa even when its wording alone trips a
  // non-technical detector (e.g. short "Can you…?" / "Why are you…?" lines).
  // A genuinely new HLD/LLD prompt still wins (checked via `direct` below).
  if (
    earlyCtx &&
    direct !== "coding_dsa" &&
    direct !== "system_design" &&
    direct !== "lld" &&
    inferPhasedThreadRoundFromContext(earlyCtx) === "coding_dsa" &&
    /\b(?:this|that) (?:variable|condition|line|code|function|implementation|check|value|loop)\b|\bin your code\b|\bwhy are you using (?:this|that)\b|\boptimi[sz]e\b|\bdo better\b|dry[- ]?run|\btrace (?:this|the|it)\b|\binvariant\b|correctness\b|brute[- ]force\b|intuition\b|edge cases?\b|instead of\b|return all\b|try (?:using|a|with)\b|\bhint\b|have you considered\b|walk me through (?:this|the) example|explain (?:this|the) example/i.test(
      question,
    )
  ) {
    return "coding_dsa";
  }
  // Same thread, but the wording alone landed on a soft default round
  // ("Can you make it faster?" → HR, "What happens if the input is empty?" → technical).
  // Rounds with their own strong signal (behavioral, project, HM, client, leadership) are left alone.
  if (
    earlyCtx &&
    (direct === "general" || direct === "hr_screening" || direct === "technical_screening") &&
    looksLikeCodingThreadFollowUp(question, earlyCtx)
  ) {
    return "coding_dsa";
  }
  // Active LLD thread: follow-ups ("Yes, cars and bikes.", "Can you implement it?",
  // "How would you prevent two vehicles from getting the same spot?", "What if payment fails?",
  // "Walk me through the end-to-end flow", "What are the trade-offs?") stay on the LLD thread
  // even when context-free rules read them as coding_dsa ("implement"), technical_screening,
  // hr_screening ("responsibilities"), project_deep_dive ("walk me through" / "trade-off"), or general.
  // Brand-new standalone DSA, HLD, SQL query, resume-project, or personal/HR/behavioral questions still leave the thread.
  const isResumeProjectSwitch =
    direct === "project_deep_dive" &&
    /\b(your (?:current |latest |recent |last |previous )?(?:project|work|role|company|team|system|architecture)|you built|at your (?:company|job)|resume|cv)\b/i.test(
      question,
    );
  if (
    earlyCtx &&
    direct !== "lld" &&
    direct !== "system_design" &&
    direct !== "behavioral" &&
    !isResumeProjectSwitch &&
    direct !== "hiring_manager" &&
    direct !== "client" &&
    direct !== "leadership" &&
    inferPhasedThreadRoundFromContext(earlyCtx) === "lld" &&
    looksLikeLldThreadContinuation(question, earlyCtx)
  ) {
    return "lld";
  }
  // Shard / schema talk that continues an HLD or LLD thread stays on that design.
  // A new query-writing ask still leaves the thread.
  if (
    earlyCtx &&
    direct === "sql_database" &&
    !sqlAnswerNeedsQueryFence(question) &&
    inferPhasedThreadRoundFromContext(earlyCtx) === "system_design" &&
    (looksLikeHldFollowUpUtterance(question) || looksLikeSystemDesignQuestion(question))
  ) {
    return "system_design";
  }
  if (
    earlyCtx &&
    direct === "sql_database" &&
    !sqlAnswerNeedsQueryFence(question) &&
    inferPhasedThreadRoundFromContext(earlyCtx) === "lld" &&
    looksLikeLldFollowUpUtterance(question)
  ) {
    return "lld";
  }
  // A database thread: short continuations ("what if they tie?") stay on it.
  // A new coding, HLD, or LLD problem still wins — checked via `direct` and below.
  if (
    earlyCtx &&
    inferInterviewThreadRoundFromContext(earlyCtx) === "sql_database" &&
    (direct === "general" || direct === "technical_screening" || direct === "hr_screening") &&
    (looksLikeSqlThreadContinuation(question) ||
      (direct !== "hr_screening" && looksLikeContextDependentFollowUp(question))) &&
    !looksLikeCodingDsaQuestion(question) &&
    !looksLikeSystemDesignQuestion(question) &&
    !looksLikeLldQuestion(question)
  ) {
    return "sql_database";
  }
  // A follow-up about the same features, decision, or users stays on the
  // product deep dive. "Prioritize those features" would otherwise read as
  // leadership, and "customer" would otherwise read as a client round.
  if (
    earlyCtx &&
    inferInterviewThreadRoundFromContext(earlyCtx) === "project_deep_dive" &&
    (direct === "leadership" || direct === "client" || direct === "general") &&
    looksLikeProductThreadFollowUp(question)
  ) {
    return "project_deep_dive";
  }
  if (direct !== "general") return direct;
  const ctx = conversationContext?.trim();
  if (!ctx) return direct;
  const threadRound = inferPhasedThreadRoundFromContext(ctx);
  if (
    threadRound === "coding_dsa" &&
    (looksLikePhasedInterviewFollowUp(question) ||
      looksLikeCodingProceedAfterClarify(question, ctx) ||
      looksLikeCorrectionOfPriorAnswer(question))
  ) {
    return "coding_dsa";
  }
  if (threadRound === "lld" && looksLikeLldFollowUpUtterance(question)) return "lld";
  if (threadRound === "system_design" && looksLikeHldFollowUpUtterance(question)) {
    return "system_design";
  }
  // Non-phased threads (project, leadership, behavioral, direct rounds): a
  // context-dependent follow-up keeps the thread round even when the latest
  // line alone names no round — this wins over the context-free LLD/HLD
  // keyword fallbacks below (e.g. "that database" on a project thread).
  // A standalone new question already returned a non-general round above,
  // so it never inherits the old thread here.
  const anyThreadRound = inferInterviewThreadRoundFromContext(ctx);
  if (
    anyThreadRound &&
    anyThreadRound !== "lld" &&
    anyThreadRound !== "system_design" &&
    anyThreadRound !== "coding_dsa" &&
    looksLikeContextDependentFollowUp(question)
  ) {
    return anyThreadRound;
  }
  if (looksLikeLldFollowUpUtterance(question)) return "lld";
  if (looksLikeHldFollowUpUtterance(question)) return "system_design";
  return direct;
}

/** New full DSA / HLD / LLD ask — prior unrelated Q&A must not skip clarification turn. */
export function looksLikeStandalonePhasedInterviewProblem(question: string): boolean {
  const round = detectSolveInterviewRound(question);
  const q = question.trim();
  if (!q) return false;
  if (isGenericPhasedFollowUpLine(q)) return false;
  if (looksLikeHldFollowUpUtterance(q)) return false;
  if (looksLikeLldFollowUpUtterance(q)) return false;
  if (round === "coding_dsa") return looksLikeStandaloneCodingProblem(q);
  if (round === "system_design") return isNewFullHldPrompt(q);
  if (round === "lld") return isNewFullLldPrompt(q);
  return false;
}

/** Full new coding prompt — do not attach unrelated prior Q&A (e.g. SQL indexes). */
export function looksLikeStandaloneCodingProblem(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (looksLikeCodingInterviewProblem(q)) return true;
  if (
    /\bgiven\b/i.test(q) &&
    /\b(array|integer|string|matrix|tree|graph|target|indices|return|find|two numbers)\b/i.test(q)
  ) {
    return true;
  }
  if (/\b(two sum|leetcode|binary search tree|linked list)\b/i.test(q)) {
    return true;
  }
  return q.length >= 80 && looksLikeCodingDsaQuestion(q);
}

/** Inferred live interview round from question text (priority order — same as mandatory user blocks). */
export type SolveInterviewRound =
  | "coding_dsa"
  | "lld"
  | "system_design"
  | "project_deep_dive"
  | "hiring_manager"
  | "client"
  | "leadership"
  | "behavioral"
  | "hr_screening"
  | "technical_screening"
  | "sql_database"
  | "general";

/** How the copilot delivers answers for this round (internal routing — never label aloud). */
export type InterviewAnswerDeliveryMode = "direct" | "discussion";

const DISCUSSION_ANSWER_ROUNDS: ReadonlySet<SolveInterviewRound> = new Set([
  "coding_dsa",
  "project_deep_dive",
  "lld",
  "system_design",
  "leadership",
]);

export function getInterviewAnswerDeliveryMode(
  round: SolveInterviewRound,
): InterviewAnswerDeliveryMode {
  if (DISCUSSION_ANSWER_ROUNDS.has(round)) return "discussion";
  return "direct";
}

/**
 * Interview round from question text (no model call).
 * Layered rules: coding/HLD/LLD greenfield prompts → phased design rounds; "explain / what is"
 * concept FAQs → technical (even when the topic mentions SOLID or patterns); HR/behavioral
 * personal signals; thread carry-forward in resolveEffectiveSolveInterviewRound.
 */
export function detectSolveInterviewRound(question: string): SolveInterviewRound {
  const q = question.trim();
  if (!q) return "general";
  // Table/query asks are not DSA, even when they say "given … write/find".
  // The detector rejects algorithm prompts, greenfield HLD/LLD, and project walkthroughs.
  if (looksLikeSqlDatabaseQuestion(q)) return "sql_database";
  if (looksLikeStarBehavioralExperienceAsk(q)) return "behavioral";
  if (looksLikeCodingDsaQuestion(q)) return "coding_dsa";
  // Concept asks beat LLD keyword false-positives (SOLID/patterns/interface mentions).
  if (looksLikeConceptualTechnicalAsk(q) && !looksLikeGreenfieldLldDesignAsk(q)) {
    if (!looksLikeSystemDesignNarrative(q) && !looksLikeSystemDesignQuestion(q)) {
      if (
        looksLikeProjectDeepDive(q) ||
        looksLikeBehavioralQuestion(q) ||
        looksLikeHrScreeningQuestion(q) ||
        looksLikeHiringManagerQuestion(q) ||
        looksLikeClientRoundQuestion(q) ||
        looksLikeLeadershipQuestion(q)
      ) {
        // Let softer rounds win when they match (e.g. "explain your project architecture").
      } else {
        return "technical_screening";
      }
    }
  }
  if (looksLikeLldQuestion(q)) return "lld";
  if (looksLikeSystemDesignQuestion(q)) return "system_design";
  // "How have you used caching / decorators / middleware…?" is technology practice, not a
  // project walkthrough (architecture / incident / decision asks still go to the project round).
  if (looksLikeTechnologyPracticeQuestion(q)) return "technical_screening";
  if (looksLikeProjectDeepDive(q)) return "project_deep_dive";
  if (looksLikeHiringManagerQuestion(q)) return "hiring_manager";
  if (looksLikeClientRoundQuestion(q)) return "client";
  if (looksLikeLeadershipQuestion(q)) return "leadership";
  if (looksLikeBehavioralQuestion(q)) return "behavioral";
  if (looksLikeHrScreeningQuestion(q)) return "hr_screening";
  if (looksLikeTechnicalScreeningQuestion(q)) return "technical_screening";
  return "general";
}

/**
 * "How would you implement rate limiting / caching / authentication?" is a conceptual
 * technical-screening question (direct answer), not a DSA problem and not HLD
 * ("Design a rate limiter" stays HLD via looksLikeSystemDesignQuestion).
 */
const CONCEPTUAL_IMPLEMENT_RE =
  /\bhow\s+(?:would|do|did|will|can|could|should)\s+(?:you|we|i)\s+(?:implement|apply|add|enforce|handle|set\s*up|build|make|prevent)\s+(?:an?\s+|the\s+)?(?:(?:api|rest|http|server[- ]side)\s+)?(?:rate[- ]limit(?:ing|er)?|throttling|caching|authentication|authorization|pagination|logging|retries|retry(?:\s+logic)?|idempotency|idempotent|api\s+versioning|error\s+handling|input\s+validation|session\s+management|file\s+uploads?|background\s+jobs?|background\s+workers?|connection\s+pooling|duplicate\s+processing)\b/i;

const DSA_KEYWORD_RE =
  /\b(array|integer|string|linked list|binary tree|graph|matrix|target|indices|substring|subarray|palindrome|leetcode|two sum|dynamic programming|recursion|sort|search|algorithm|complexity|given an)\b/i;

const PROGRAM_WORD_PREFIX = String.raw`(?:(?:short|simple|small|quick|basic|java|python|c\+\+|c#|c|javascript|js|typescript|go|golang|kotlin|ruby|rust|php|swift)\s+){0,2}`;

/**
 * An explicit ask for code: "Write a program / a Java function / code to …",
 * "Give me the logic to …", "What is the program for …", or a bare "Program to …".
 */
const CODE_WRITING_ASK_RE = new RegExp(
  [
    String.raw`\b(?:write|code|create|develop)\s+(?:me\s+)?(?:a\s+|an\s+|the\s+|some\s+)?${PROGRAM_WORD_PREFIX}(?:program|function|method|code|logic|algorithm)\b`,
    String.raw`\b(?:what(?:'s| is| will be)|tell me|give me|show me|explain)\s+(?:a\s+|the\s+)${PROGRAM_WORD_PREFIX}(?:program|code|logic|algorithm)\s+(?:to|for|of)\b`,
    String.raw`^(?:a\s+)?${PROGRAM_WORD_PREFIX}(?:program|code|function)\s+(?:to|for)\b`,
  ].join("|"),
  "i",
);

/** What a small interview program works on: numbers, digits, characters, words, patterns. */
const PROGRAM_SUBJECT_RE =
  /\b(?:numbers?|digits?|integers?|characters?|letters?|words?|sentences?|vowels?|consonants?|elements?|series|sequence|patterns?|leap year|multiplication table|fibonacci|factorial|prime|armstrong|palindrom\w*|anagrams?|gcd|hcf|lcm|fizz\s?buzz|parenthes[ei]s|brackets|permutations?|binary|decimal)\b/i;

/** Classic programs that are coding tasks even without the words "write a program". */
const CLASSIC_PROGRAM_RE =
  /\b(?:fibonacci|factorial|prime numbers?|(?:is|are|a|whether (?:it is|it's)) prime|armstrong|palindrom\w*|anagrams?|gcd|hcf|lcm|leap year|even or odd|odd or even|sum of (?:the |its )?digits|fizz\s?buzz|power of (?:two|2)|non[- ]repeat(?:ing|ed) (?:character|element|number|letter)s?|(?:second|third|kth|k-th|nth) (?:largest|smallest|highest|lowest)|balanced (?:parentheses|brackets)|permutations of|(?:pyramid|star|triangle|diamond) pattern|multiplication table|reverse (?:a|the|each|every) (?:number|word|sentence)|reverse the words|number of (?:words|vowels|consonants|characters|digits|letters)|decimal (?:number )?to binary|binary (?:number )?to decimal|numbers? (?:from|between) \d)/i;

/** Opening verb of a spoken task: "Check whether…", "Print all…", "Can you find…". */
const PROGRAM_TASK_OPENER_RE =
  /^(?:(?:ok(?:ay)?|so|now|next|alright|and|please)[,\s]+)*(?:(?:can|could|would|will)\s+you\s+(?:please\s+)?)?(?:check|print|find|reverse|count|swap|generate|calculate|compute|determine|convert|display|solve)\b/i;

/** "How do you check / would you reverse …" — the same task asked as a question. */
const PROGRAM_HOW_TO_RE =
  /^how\s+(?:do|would|will|can|could|should)\s+(?:you|we|i)\s+(?:check|find|print|reverse|count|swap|generate|calculate|compute|determine|convert|write|code)\b/i;

/** Wording that marks a database, web, infra, or people question rather than a small program. */
const NOT_A_PROGRAM_CONTEXT_RE =
  /\b(?:sql|quer(?:y|ies)|(?<!multiplication )(?<!hash )table|database|salar(?:y|ies)|employees?|departments?|apis?|endpoints?|rest(?:ful)?|react|components?|html|css|docker\w*|kubernetes|terraform|pipelines?|unit tests?|shell script|bash|regex|regular expressions?|design patterns?|kafka|production|deployments?|incidents?|your (?:team|manager|project|company|role|experience|current|last|previous)|have you|did you|tell me about|describe a time)\b/i;

/**
 * Short spoken coding asks that name no array/string keyword: "Write a program to check
 * whether a number is prime", "Print the Fibonacci series", "Check if two words are anagrams",
 * "How do you reverse a number?". Requires an explicit ask for code plus something a small
 * program works on, or a task verb plus a classic program name.
 */
function looksLikeShortProgramAsk(q: string): boolean {
  if (q.length > 320 || NOT_A_PROGRAM_CONTEXT_RE.test(q)) return false;
  if (CODE_WRITING_ASK_RE.test(q) && PROGRAM_SUBJECT_RE.test(q)) return true;
  return (PROGRAM_TASK_OPENER_RE.test(q) || PROGRAM_HOW_TO_RE.test(q)) && CLASSIC_PROGRAM_RE.test(q);
}

/**
 * Pointer back at the solution already in the thread. A relative clause
 * ("a function that returns …") is not a pointer.
 */
const POINTS_AT_PRIOR_SOLUTION_RE =
  /\b(?:it|this|these|those|the same|above|previous|earlier|your (?:code|solution|approach|algorithm|function|logic|answer|program)|that(?!\s+(?:returns?|takes?|accepts?|checks?|prints?|finds?|counts?|reverses?|calculates?|computes?|generates?|converts?|sorts?|removes?|swaps?|adds?|sums?|is|are|has|have|can|will|should)\b))\b/i;

/**
 * A new small coding problem stated in one short line, as opposed to a follow-up on the
 * solution already in the thread: "Write a program to check whether a number is prime",
 * "Implement a stack using two queues". "Write code to handle negative numbers" and
 * "Implement it with a stack" stay follow-ups.
 */
export function looksLikeNewShortCodingProblem(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (looksLikeShortProgramAsk(q)) {
    if (CLASSIC_PROGRAM_RE.test(q)) return true;
    return !POINTS_AT_PRIOR_SOLUTION_RE.test(q) && !CODING_THREAD_FOLLOW_UP_RE.test(q);
  }
  // "Implement a/an <structure> …" names a new thing to build; "implement it/this/the …" does not.
  return (
    /^(?:(?:ok(?:ay)?|so|now|next|alright|and|please)[,\s]+)*(?:(?:can|could|would|will)\s+you\s+(?:please\s+)?)?implement\s+an?\s/i.test(
      q,
    ) &&
    !POINTS_AT_PRIOR_SOLUTION_RE.test(q) &&
    looksLikeCodingDsaQuestion(q)
  );
}

export function looksLikeCodingDsaQuestion(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (looksLikeCodingInterviewProblem(q)) return true;
  // Greenfield LLD / machine-coding prompts that say "implement a Vending Machine / Parking Lot"
  // belong to LLD, not LeetCode DSA.
  if (!DSA_KEYWORD_RE.test(q) && looksLikeGreenfieldLldDesignAsk(q)) return false;
  if (CONCEPTUAL_IMPLEMENT_RE.test(q) && !DSA_KEYWORD_RE.test(q)) return false;
  // "Did you implement dependency injection in your project?" and
  // "what are the benefits of implementing this?" are not coding problems.
  if (
    !DSA_KEYWORD_RE.test(q) &&
    /\bimplement(?:ed|ing|s)?\b/i.test(q) &&
    /\b(?:your projects?|in your project|did you implement|have you implemented|benefits? of implement|what would happen|why do we use|action filters?|dependency injection)\b/i.test(
      q,
    )
  ) {
    return false;
  }
  if (DSA_KEYWORD_RE.test(q) || /\bimplement\b/i.test(q)) {
    return true;
  }
  if (/\bgiven\b/i.test(q) && /\b(return|find|determine|compute|write)\b/i.test(q)) {
    return true;
  }
  return looksLikeShortProgramAsk(q);
}

export function isQualitySolvePath(options: SolveRoutingInput): boolean {
  if (options.imageBase64) return true;
  if (options.source === "screenshot") return true;
  if (options.source === "text") return true;
  // Voice-only (no screen): always speed path — model + low reasoning; token caps may still bump for DSA.
  if (options.source === "voice" && !options.imageBase64) return false;
  return Boolean(options.questionText?.trim());
}

/**
 * Nano is reserved for tiny spoken follow-ups ("why?", "next?", "time complexity?").
 * Never used when a screenshot is attached.
 */
export function isTrivialVoiceFollowUp(options: SolveRoutingInput): boolean {
  if (options.imageBase64) return false;
  if (options.source !== "voice") return false;
  const ctx = options.conversationContext?.trim();
  if (!ctx) return false;
  const threadRound = inferPhasedThreadRoundFromContext(ctx);
  if (threadRound === "coding_dsa" || threadRound === "lld") return false;
  const q = options.questionText?.trim() || "";
  if (!q) return false;
  if (looksLikeCodingProceedSignal(q, options.conversationContext)) return false;
  if (q.length > 80) return false;
  const words = q.split(/\s+/).filter(Boolean);
  if (words.length > 8) return false;
  if (words.length <= 4) return true;
  return /^(why|ok|okay|next|continue|go on|and then|what(?:'s| is)? next|time complexity|space complexity|big o|edge cases?|can you (?:repeat|summarize)|repeat|summarize)\b/i.test(
    q,
  );
}

export function getMaxOutputTokens() {
  const parsed = Number(process.env.OPENAI_MAX_TOKENS ?? "2400");
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 2400;
}

/** Screenshot / text / fused answers — room for coding + design. */
export function getQualityAnswerMaxTokens() {
  const parsed = Number(process.env.OPENAI_SCREENSHOT_MAX_TOKENS ?? "1600");
  if (!Number.isFinite(parsed) || parsed <= 0) return 1600;
  const ceiling = Math.max(getMaxOutputTokens(), 1600);
  return Math.min(Math.max(Math.floor(parsed), 1200), ceiling);
}

/** Simple behavioral asks (weakness, how do you handle…) — stay brief. */
const BEHAVIORAL_SHORT_MAX_TOKENS = 420;
/** STAR / "tell me about a time" — room for situation, actions, and result (~50–75s spoken). */
const BEHAVIORAL_STORY_MAX_TOKENS = 780;

function looksLikeBehavioralStoryAsk(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (looksLikeSoftBehavioralAsk(q)) return false;
  if (
    /^(?:how (?:do|would|did) you|what (?:is|does)|what are your)\b/i.test(q) &&
    !/\b(tell me about|describe a|give me an example|have you ever|when did you)\b/i.test(q)
  ) {
    return false;
  }
  return looksLikeStarBehavioralExperienceAsk(q) || looksLikeBehavioralQuestion(q);
}

/** Fast generation without the old 2400-token resume bump — sized to THIS-TURN spoken targets. */
function behavioralAnswerMaxTokens(question: string): number {
  if (!looksLikeBehavioralStoryAsk(question)) {
    return BEHAVIORAL_SHORT_MAX_TOKENS;
  }
  return BEHAVIORAL_STORY_MAX_TOKENS;
}

/** Voice-only path — defaults to OPENAI_MAX_TOKENS; prompts calibrate length by experience. */
export function getVoiceAnswerMaxTokens() {
  const ceiling = getMaxOutputTokens();
  const parsed = Number(process.env.OPENAI_VOICE_MAX_TOKENS ?? String(ceiling));
  if (!Number.isFinite(parsed) || parsed <= 0) return ceiling;
  return Math.min(Math.max(Math.floor(parsed), 600), ceiling);
}

/** LLD coding / code-modification stage needs room for a runnable core, not a spoken paragraph. */
export function looksLikeLldImplementationAsk(question: string): boolean {
  return (
    /\b(implement(?:ation)?|write (?:the |a |some )?(?:full |complete |working |core )?(?:[a-z+#]{1,14}\s+)?(?:code|implementation|method|class|classes|service|logic)|show (?:me )?(?:the )?(?:[a-z+#]{1,14}\s+)?(?:code|implementation)|code (?:it|this|that|the)|runnable code|working code|unit tests?|modify (?:the |your )?(?:code|method|class|implementation)|update (?:the |your )?(?:code|method|class|implementation)|refactor (?:the |your )?(?:code|method|class|implementation)|rewrite (?:the |your )?(?:code|method|class)|fix (?:the |this )?(?:code|bug|race)|review (?:this|the|your) (?:code|implementation))\b/i.test(
      question,
    ) ||
    /\b(?:modify|update|refactor|rewrite|extend)\s+(?:the\s+)?[a-zA-Z_][a-zA-Z0-9_]*\b/i.test(
      question,
    )
  );
}

export function getAnswerMaxTokens(options: SolveRoutingInput, question: string) {
  const design = looksLikeDesignQuestion(question);
  if (options.interactiveHandsOn) {
    const base = getMaxOutputTokens();
    if (design) return Math.max(base, 2800);
    return Math.max(base, getQualityAnswerMaxTokens());
  }

  if (isQualitySolvePath(options)) {
    const base = getQualityAnswerMaxTokens();
    const earlyRound = resolveEffectiveSolveInterviewRound(
      question,
      options.conversationContext,
    );
    // A coding follow-up often still says "design", which used to cap the reply at the
    // short design budget and cut the implementation off.
    if (
      earlyRound === "lld" &&
      Boolean(options.conversationContext?.trim()) &&
      looksLikeLldImplementationAsk(question)
    ) {
      return Math.max(base, getMaxOutputTokens(), 4096);
    }
    if (design) return Math.max(base, 2800);
    // Screenshot with no transcript: the round is unknown until the model reads the
    // screen. Service DSA answers a coding capture in one reply (approach, complete
    // code, dry run, complexity), so it needs the same room as a typed DSA problem.
    if (!question.trim() && options.imageBase64 && options.companyType !== "product") {
      return Math.max(base, getMaxOutputTokens());
    }
    // Multi Screenshot Mode: bug-find / long code + full corrected impl needs room.
    if (options.imageBase64s && options.imageBase64s.length > 1) {
      return Math.max(base, getMaxOutputTokens(), 3200);
    }
    const round = resolveEffectiveSolveInterviewRound(
      question,
      options.conversationContext,
    );
    // Before needsResume — most behavioral lines match questionNeedsResume and used to
    // inherit the 2400-token ceiling, slowing generation for ~1-minute spoken answers.
    if (round === "behavioral") {
      return behavioralAnswerMaxTokens(question);
    }
    if (round === "leadership") {
      return Math.min(Math.max(base, 900), 1200);
    }
    const needsResume =
      Boolean(question.trim()) && questionNeedsResume(question);
    if (needsResume) return Math.max(base, getMaxOutputTokens());
    if (looksLikeCodingDsaQuestion(question)) {
      return Math.max(base, getMaxOutputTokens());
    }
    if (round === "technical_screening" || round === "sql_database") {
      return Math.max(base, 1600, getMaxOutputTokens());
    }
    if (round === "project_deep_dive") {
      return Math.max(base, 1800, getMaxOutputTokens());
    }
    if (round === "lld" && looksLikeLldImplementationAsk(question)) {
      return Math.max(base, getMaxOutputTokens(), 4096);
    }
    return base;
  }

  const voice = getVoiceAnswerMaxTokens();
  const ctx = options.conversationContext?.trim();
  if (ctx && inferPhasedThreadRoundFromContext(ctx) === "coding_dsa") {
    return Math.max(voice, getQualityAnswerMaxTokens(), getMaxOutputTokens());
  }
  if (looksLikeCodingDsaQuestion(question)) {
    // Opening may be questions only, or the full remaining stages when the
    // problem is already specified. Keep room for code either way.
    return Math.max(voice, getQualityAnswerMaxTokens(), getMaxOutputTokens());
  }
  if (
    detectSolveInterviewRound(question) === "technical_screening" ||
    detectSolveInterviewRound(question) === "sql_database"
  ) {
    return Math.max(voice, 1600, getQualityAnswerMaxTokens());
  }
  if (detectSolveInterviewRound(question) === "project_deep_dive") {
    return Math.max(voice, 1800, getQualityAnswerMaxTokens());
  }
  if (
    resolveEffectiveSolveInterviewRound(question, options.conversationContext) ===
    "behavioral"
  ) {
    return behavioralAnswerMaxTokens(question);
  }
  if (detectSolveInterviewRound(question) === "leadership") {
    return Math.max(voice, 1600, getQualityAnswerMaxTokens());
  }
  if (
    resolveEffectiveSolveInterviewRound(question, options.conversationContext) === "lld" &&
    looksLikeLldImplementationAsk(question)
  ) {
    return Math.max(voice, getQualityAnswerMaxTokens(), 4096);
  }
  return design ? Math.max(voice, 1600) : voice;
}

/** Screenshot answers — high detail so statement body / code stays readable. */
export function getAnswerImageDetail(): "low" | "high" | "auto" {
  const env = process.env.OPENAI_IMAGE_DETAIL?.trim().toLowerCase();
  if (env === "high" || env === "auto" || env === "low") return env;
  return "high";
}
