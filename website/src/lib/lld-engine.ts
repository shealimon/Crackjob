import { codeLanguageFenceTag } from "@/lib/prompts";
import { splitSpokenAndCode } from "@/lib/answer-length";
import type { PhasedInterviewTurn } from "@/lib/interview-round-strategy";

/**
 * Universal Low-Level Design (LLD) interview intelligence engine.
 *
 * Works dynamically across ANY object-oriented or machine-coding LLD problem —
 * no problem-specific hardcoded solutions. Provides:
 * 1. Dynamic 20-category LLD question classification.
 * 2. Structured internal design-context extraction from conversation history.
 * 3. Category-tailored, consistency-aware prompt blocks.
 * 4. Deterministic code & claim-truthfulness validation (language, syntax
 *    structure, stubs, thread-safety/transaction/idempotency claims, scope).
 * 5. Independent validation-model selection & review prompt orchestration for
 *    complex implementations only (never for small conceptual follow-ups).
 */

export const LLD_QUESTION_CATEGORIES = [
  "problem_understanding",
  "requirement_clarification",
  "functional_requirements",
  "non_functional_requirements",
  "domain_modelling",
  "entity_class_identification",
  "class_responsibilities",
  "class_relationships",
  "interface_abstraction_design",
  "solid_principles",
  "design_patterns",
  "business_logic_workflows",
  "code_implementation",
  "concurrency_thread_safety",
  "exception_failure_handling",
  "edge_cases",
  "extensibility_scalability",
  "design_tradeoffs",
  "code_modification_followup",
  "code_review_validation",
] as const;

export type LldQuestionCategory = (typeof LLD_QUESTION_CATEGORIES)[number];

/** Coarse routing stage shared with `dsa-model-route.ts`. */
export type LldModelStage =
  | "requirements"
  | "entities"
  | "relationships"
  | "patterns"
  | "code"
  | "concurrency";

export type LldTurnPair = {
  question: string;
  answer: string;
};

/**
 * Structured internal design context maintained deterministically across turns
 * of an LLD discussion. Built from the FULL conversation history BEFORE any
 * raw-text truncation so earlier confirmed requirements, entities, interfaces,
 * and decisions are never lost when code appears in later turns.
 */
export type LldDesignContext = {
  originalProblem: string;
  programmingLanguage: string;
  confirmedRequirements: string[];
  assumptions: string[];
  outOfScope: string[];
  domainEntities: string[];
  interfacesAbstractions: string[];
  designPatternsUsed: string[];
  importantMethods: string[];
  previousDecisions: string[];
  knownConstraints: string[];
  hasCode: boolean;
  latestCodeLanguage: string | null;
  latestCodePreview: string;
  turnCount: number;
  lastAnswerWasClarify: boolean;
  completedCategories: LldQuestionCategory[];
};

export type LldTurnClassification = {
  category: LldQuestionCategory;
  secondaryCategories: LldQuestionCategory[];
  modelStage: LldModelStage;
  expectsCode: boolean;
  isFullImplementationRequest: boolean;
  isDesignChallenge: boolean;
  isClarificationAnswer: boolean;
  complexitySignals: string[];
};

export type LldValidationIssueCode =
  | "WRONG_LANGUAGE"
  | "UNCLOSED_CODE_FENCE"
  | "UNBALANCED_DELIMITERS"
  | "UNIMPLEMENTED_STUB"
  | "UNSUPPORTED_CONCURRENCY_CLAIM"
  | "UNSUPPORTED_TRANSACTION_CLAIM"
  | "UNSUPPORTED_IDEMPOTENCY_CLAIM"
  | "SCOPE_CONSISTENCY_VIOLATION"
  | "MISSING_ESTABLISHED_DESIGN"
  | "MOCK_INTERVIEW_ARTIFACT";

export type LldValidationIssue = {
  code: LldValidationIssueCode;
  severity: "critical" | "warning";
  message: string;
};

export type LldValidationReport = {
  ok: boolean;
  issues: LldValidationIssue[];
  needsIndependentReview: boolean;
};

// ── Conversation parsing & structured design context extraction ──────────────

export function parseQaTurns(conversationContext?: string): LldTurnPair[] {
  const raw = conversationContext?.trim() ?? "";
  if (!raw) return [];
  const blocks = raw.split(/\n(?=Q:\s)/);
  const turns: LldTurnPair[] = [];
  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^Q:\s*([\s\S]*?)(?:\nA:\s*([\s\S]*))?$/);
    if (!match) continue;
    const question = (match[1] ?? "").trim();
    const answer = (match[2] ?? "").trim();
    if (question || answer) {
      turns.push({ question, answer });
    }
  }
  return turns;
}

const GENERIC_PASCAL_STOPWORDS = new Set([
  "I",
  "A",
  "The",
  "This",
  "That",
  "These",
  "Those",
  "We",
  "Yes",
  "No",
  "For",
  "If",
  "When",
  "Where",
  "How",
  "What",
  "Why",
  "Each",
  "Every",
  "Some",
  "Any",
  "All",
  "First",
  "Second",
  "Third",
  "Next",
  "Finally",
  "Here",
  "There",
  "Note",
  "Step",
  "Stage",
  "Core",
  "Main",
  "In",
  "On",
  "To",
  "Of",
  "By",
  "With",
  "From",
  "Into",
  "Not",
  "Only",
  "Also",
  "Then",
  "Now",
  "Let",
  "Assume",
  "Design",
  "System",
  "Pattern",
  "Strategy",
  "Factory",
  "Observer",
  "Singleton",
  "Decorator",
  "Adapter",
  "Builder",
  "Command",
  "Template",
  "State",
  "SOLID",
  "OOP",
  "LLD",
  "HLD",
  "UML",
  "API",
  "HTTP",
  "JSON",
  "UUID",
  "SQL",
  "NoSQL",
  "String",
  "Integer",
  "Boolean",
  "Double",
  "Float",
  "Long",
  "Object",
  "List",
  "Map",
  "Set",
  "HashMap",
  "HashSet",
  "ArrayList",
  "ConcurrentHashMap",
  "Optional",
  "Promise",
  "Error",
  "Exception",
  "RuntimeException",
  "IllegalArgumentException",
  "IllegalStateException",
  "ValueError",
  "TypeError",
  "KeyError",
  "Date",
  "Time",
  "Instant",
  "LocalDateTime",
  "Duration",
  "Thread",
  "Lock",
  "ReentrantLock",
  "Mutex",
  "Java",
  "Python",
  "TypeScript",
  "JavaScript",
  "Golang",
  "Rust",
  "Kotlin",
  "Swift",
  "Ruby",
  "Dart",
  "PHP",
  "BigDecimal",
]);

function dedupeCapped(items: string[], max: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const clean = item.trim().replace(/\s+/g, " ");
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

function extractDeclaredTypesFromCode(code: string): {
  entities: string[];
  interfaces: string[];
  methods: string[];
} {
  const entities: string[] = [];
  const interfaces: string[] = [];
  const methods: string[] = [];

  // Classes, structs, records, enums across Java/TS/JS/Python/C#/C++/Go/Rust/Kotlin/Swift/PHP/Ruby
  const classMatches = code.matchAll(
    /\b(?:class|enum(?:\s+class)?|struct|record|data\s+class|sealed\s+class)\s+([A-Z][A-Za-z0-9_]*)\b/g,
  );
  for (const m of classMatches) {
    if (m[1]) entities.push(m[1]);
  }
  // Go structs: `type Foo struct`
  const goStructMatches = code.matchAll(/\btype\s+([A-Z][A-Za-z0-9_]*)\s+struct\b/g);
  for (const m of goStructMatches) {
    if (m[1]) entities.push(m[1]);
  }
  // Interfaces, traits, protocols, abstract classes, Go interfaces
  const ifaceMatches = code.matchAll(
    /\b(?:interface|trait|protocol|abstract\s+class)\s+([A-Z][A-Za-z0-9_]*)\b/g,
  );
  for (const m of ifaceMatches) {
    if (m[1]) interfaces.push(m[1]);
  }
  const goIfaceMatches = code.matchAll(/\btype\s+([A-Z][A-Za-z0-9_]*)\s+interface\b/g);
  for (const m of goIfaceMatches) {
    if (m[1]) interfaces.push(m[1]);
  }
  // Python ABC / Protocol
  const pyAbcMatches = code.matchAll(
    /\bclass\s+([A-Z][A-Za-z0-9_]*)\s*\([^)]*\b(?:ABC|Protocol)\b[^)]*\)/g,
  );
  for (const m of pyAbcMatches) {
    if (m[1]) interfaces.push(m[1]);
  }

  // Method declarations
  const pyMethods = code.matchAll(/\bdef\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)\n]{0,80})\)/g);
  for (const m of pyMethods) {
    if (m[1] && !m[1].startsWith("__")) methods.push(`${m[1]}(${(m[2] ?? "").trim()})`);
  }
  const cLikeMethods = code.matchAll(
    /\b(?:public|private|protected|async|override|virtual|static|synchronized|fun|fn|func)\s+(?:(?:static|final|synchronized|async|override)\s+)*(?:[A-Za-z0-9_<>,?[\].*\s]{1,40}\s+)?([a-z][A-Za-z0-9_]*)\s*\(([^)\n]{0,80})\)/g,
  );
  for (const m of cLikeMethods) {
    const name = m[1];
    if (name && !/^(if|for|while|switch|catch|return|new|super|this)$/.test(name)) {
      methods.push(`${name}(${(m[2] ?? "").trim()})`);
    }
  }
  // TS/JS class methods: `  allocateSpot(vehicle: Vehicle): Spot`
  const tsMethods = code.matchAll(
    /^\s*(?:async\s+)?([a-z][A-Za-z0-9_]{2,})\s*\(([^)\n]{0,80})\)\s*(?::\s*[A-Za-z0-9_<>,|\s[\]?]+)?\s*\{/gm,
  );
  for (const m of tsMethods) {
    const name = m[1];
    if (name && !/^(if|for|while|switch|catch|return|constructor|function)$/.test(name)) {
      methods.push(`${name}(${(m[2] ?? "").trim()})`);
    }
  }

  return {
    entities: dedupeCapped(entities, 20),
    interfaces: dedupeCapped(interfaces, 12),
    methods: dedupeCapped(methods, 18),
  };
}

function extractTypesFromProse(text: string): {
  entities: string[];
  interfaces: string[];
  methods: string[];
} {
  const entities: string[] = [];
  const interfaces: string[] = [];
  const methods: string[] = [];

  // Multi-word PascalCase identifiers (e.g. ParkingLot, ParkingSpot, SpotAllocationStrategy)
  const camelTypeMatches = text.matchAll(/\b([A-Z][a-z]+[A-Z][A-Za-z0-9]*)\b/g);
  for (const m of camelTypeMatches) {
    const name = m[1];
    if (!name || GENERIC_PASCAL_STOPWORDS.has(name)) continue;
    if (/(?:Strategy|Factory|Repository|Interface|Listener|Observer|Handler|Policy|Provider|Gateway|Channel|Notifier|Allocator|Scheduler|Validator|Comparator|State)$/.test(name)) {
      interfaces.push(name);
    }
    entities.push(name);
  }

  // Backticked type names (`Spot`, `Floor`, `Ticket`, `Elevator`, `Book`, `Account`)
  const backtickTypes = text.matchAll(/`([A-Z][A-Za-z0-9_]{2,})`/g);
  for (const m of backtickTypes) {
    const name = m[1];
    if (name && !GENERIC_PASCAL_STOPWORDS.has(name)) entities.push(name);
  }

  // Explicitly named classes/enums/interfaces in prose
  const explicitEntities = text.matchAll(
    /\b(?:class|entity|enum|model|service|value object)\s+`?([A-Z][A-Za-z0-9_]*)`?/gi,
  );
  for (const m of explicitEntities) {
    const name = m[1];
    if (name && /^[A-Z]/.test(name) && !GENERIC_PASCAL_STOPWORDS.has(name)) {
      entities.push(name);
    }
  }
  const explicitIfaces = text.matchAll(
    /\b(?:interface|abstract class|trait|protocol)\s+`?([A-Z][A-Za-z0-9_]*)`?/gi,
  );
  for (const m of explicitIfaces) {
    const name = m[1];
    if (name && /^[A-Z]/.test(name) && !GENERIC_PASCAL_STOPWORDS.has(name)) {
      interfaces.push(name);
    }
  }

  // Comma-separated list after "classes:" / "entities:" / "I would use ..."
  const listMatch = text.match(
    /\b(?:use|have|create|include|classes?|entities?|models?)\s*(?:like|such as|are|:)?\s*([A-Z][A-Za-z0-9_]*(?:\s*,\s*[A-Z][A-Za-z0-9_]*){1,10}(?:\s*,?\s*and\s+[A-Z][A-Za-z0-9_]*)?)/,
  );
  if (listMatch?.[1]) {
    const names = listMatch[1].match(/\b[A-Z][A-Za-z0-9_]{2,}\b/g) ?? [];
    for (const n of names) {
      if (!GENERIC_PASCAL_STOPWORDS.has(n)) entities.push(n);
    }
  }

  // Backticked method calls like `allocateSpot(...)` or `parkVehicle()`
  const proseMethods = text.matchAll(/`?([a-z][a-zA-Z0-9_]{2,}\([^)\n`]{0,50}\))`?/g);
  for (const m of proseMethods) {
    if (m[1] && !/^(e\.g|i\.e|for|if|while|switch|when)\(/i.test(m[1])) {
      methods.push(m[1]);
    }
  }

  return {
    entities: dedupeCapped(entities, 20),
    interfaces: dedupeCapped(interfaces, 12),
    methods: dedupeCapped(methods, 16),
  };
}

const KNOWN_PATTERNS: ReadonlyArray<readonly [string, RegExp]> = [
  ["Strategy", /\bstrategy\s+pattern\b|\b(?:allocation|pricing|eviction|scheduling|routing|split|payment|retry|matching|notification)\s+strateg(?:y|ies)\b/i],
  ["Factory", /\bfactory\s+pattern\b|\babstract\s+factory\b|\bfactory\s+(?:method|class)\b/i],
  ["State", /\bstate\s+pattern\b|\bstate\s+machine\b/i],
  ["Observer", /\bobserver\s+pattern\b|\bpub[- ]?sub\b|\bevent\s+listener\b/i],
  ["Decorator", /\bdecorator\s+pattern\b/i],
  ["Adapter", /\badapter\s+pattern\b/i],
  ["Builder", /\bbuilder\s+pattern\b/i],
  ["Singleton", /\bsingleton\s+pattern\b|\bsingleton\b/i],
  ["Command", /\bcommand\s+pattern\b/i],
  ["Template Method", /\btemplate\s+method\b/i],
  ["Repository", /\brepository\s+pattern\b/i],
  ["Chain of Responsibility", /\bchain\s+of\s+responsibility\b/i],
];

function extractDesignPatterns(text: string): string[] {
  const found: string[] = [];
  for (const [name, re] of KNOWN_PATTERNS) {
    if (re.test(text)) found.push(name);
  }
  return found;
}

function extractSentencesMatching(text: string, re: RegExp, max: number): string[] {
  const sentences = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8 && s.length <= 240);
  const matches: string[] = [];
  for (const s of sentences) {
    if (re.test(s)) {
      matches.push(s);
      if (matches.length >= max) break;
    }
  }
  return matches;
}

function extractFencedCodeWithLang(text: string): Array<{ lang: string; code: string }> {
  const blocks: Array<{ lang: string; code: string }> = [];
  const re = /```([a-zA-Z0-9_+#.-]*)\r?\n([\s\S]*?)```/g;
  for (const m of text.matchAll(re)) {
    blocks.push({
      lang: (m[1] ?? "").trim().toLowerCase(),
      code: (m[2] ?? "").trim(),
    });
  }
  return blocks;
}

function answerLooksLikeClarifyOnly(answer: string): boolean {
  const trimmed = answer.trim();
  if (!trimmed) return false;
  if (/```/.test(trimmed)) return false;
  const hasQuestion = /\?/.test(trimmed);
  const hasDesignDump = /\b(composition|aggregation|implements|extends|ReentrantLock|synchronized|strategy pattern)\b/i.test(
    trimmed,
  );
  return hasQuestion && !hasDesignDump && trimmed.length <= 900;
}

/**
 * Extracts a structured internal LLD design context from full conversation
 * history so requirements, assumptions, entities, interfaces, patterns,
 * constraints, and implemented code remain consistent across every turn.
 */
export function extractLldDesignContext(input: {
  question: string;
  conversationContext?: string;
  codeLanguage?: string;
}): LldDesignContext {
  const turns = parseQaTurns(input.conversationContext);
  const programmingLanguage = input.codeLanguage?.trim() || "";
  const originalProblem = turns[0]?.question || input.question.trim();

  const confirmedRequirements: string[] = [];
  const assumptions: string[] = [];
  const outOfScope: string[] = [];
  const entities: string[] = [];
  const interfaces: string[] = [];
  const patterns: string[] = [];
  const methods: string[] = [];
  const previousDecisions: string[] = [];
  const knownConstraints: string[] = [];
  const completedCategories: LldQuestionCategory[] = [];

  let hasCode = false;
  let latestCodeLanguage: string | null = null;
  let latestCodePreview = "";

  turns.forEach((turn, idx) => {
    const q = turn.question;
    const a = turn.answer;
    const { spoken } = splitSpokenAndCode(a);
    const fenced = extractFencedCodeWithLang(a);

    // Turn 0 Q is the original problem; subsequent short/constraint interviewer lines
    // carry confirmed requirements directly from the interviewer.
    if (idx === 0) {
      if (q) confirmedRequirements.push(`Problem: ${q}`);
    } else if (
      q &&
      (/^(?:yes|yeah|yep|correct|right|only|no|assume|let'?s|we (?:need|want|support|only)|support|keep it)\b/i.test(
        q,
      ) ||
        /\b(only|must|should|support|required|floors?|elevators?|vehicles?|cars?|bikes?|seats?|channels?|currencies?|users?|in[- ]memory|no payment|out of scope|single|multiple|concurrent|thread[- ]?safe)\b/i.test(
          q,
        )) &&
      !/\b(what classes|how do|why did|implement|write the code|show me the code)\b/i.test(q)
    ) {
      confirmedRequirements.push(q);
    }

    // Constraints mentioned by the interviewer (numbers, limits, exclusions)
    if (
      q &&
      (/\b(\d+|only|no\s+\w+|without|must|cannot|never|single|multiple|in[- ]memory|concurrent|thread[- ]?safe|real[- ]time)\b/i.test(
        q,
      ) ||
        /\b(constraint|limit|maximum|minimum|at most|at least)\b/i.test(q))
    ) {
      knownConstraints.push(q);
    }

    // Assumptions & out-of-scope stated in candidate answers
    assumptions.push(
      ...extractSentencesMatching(
        spoken,
        /\b(assum(?:e|ing|ption)|treat this as|default to|start with|for now)\b/i,
        3,
      ),
    );
    outOfScope.push(
      ...extractSentencesMatching(
        `${q}\n${spoken}`,
        /\b(out of scope|not (?:in scope|needed|supporting|required)|skip(?:ping)?|exclud(?:e|ing)|no (?:payment|ui|auth|persistence|database|distributed))\b/i,
        3,
      ),
    );

    // Entities, interfaces, methods from prose and code
    const proseExtracted = extractTypesFromProse(spoken);
    entities.push(...proseExtracted.entities);
    interfaces.push(...proseExtracted.interfaces);
    methods.push(...proseExtracted.methods);

    if (fenced.length > 0) {
      hasCode = true;
      const lastBlock = fenced[fenced.length - 1]!;
      latestCodeLanguage = lastBlock.lang || latestCodeLanguage;
      latestCodePreview = lastBlock.code.slice(0, 1200);
      for (const block of fenced) {
        const codeExtracted = extractDeclaredTypesFromCode(block.code);
        entities.push(...codeExtracted.entities);
        interfaces.push(...codeExtracted.interfaces);
        methods.push(...codeExtracted.methods);
      }
    }

    patterns.push(...extractDesignPatterns(`${q}\n${spoken}`));

    // Key design decisions (locking, composition, strategy, state, rollback, idempotency)
    previousDecisions.push(
      ...extractSentencesMatching(
        spoken,
        /\b(composition|aggregation|interface|lock|mutex|atomic|optimistic|pessimistic|strategy|state machine|factory|observer|rollback|idempoten|decouple|encapsulat|single responsibility|open[- ]closed)\b/i,
        3,
      ),
    );

    // Track completed categories for progress awareness
    if (fenced.length > 0) {
      completedCategories.push("code_implementation");
    } else if (idx === 0) {
      completedCategories.push("problem_understanding");
    } else if (proseExtracted.entities.length >= 2) {
      completedCategories.push("entity_class_identification");
    }
    if (/\b(composition|aggregation|association|inheritance)\b/i.test(spoken)) {
      completedCategories.push("class_relationships");
    }
    if (extractDesignPatterns(spoken).length > 0) {
      completedCategories.push("design_patterns");
    }
    if (/\b(lock|mutex|synchronized|atomic|thread[- ]?safe|race condition)\b/i.test(spoken)) {
      completedCategories.push("concurrency_thread_safety");
    }
  });

  const lastAnswer = turns[turns.length - 1]?.answer ?? "";

  return {
    originalProblem,
    programmingLanguage,
    confirmedRequirements: dedupeCapped(confirmedRequirements, 8),
    assumptions: dedupeCapped(assumptions, 6),
    outOfScope: dedupeCapped(outOfScope, 5),
    domainEntities: dedupeCapped(entities, 18),
    interfacesAbstractions: dedupeCapped(interfaces, 10),
    designPatternsUsed: dedupeCapped(patterns, 8),
    importantMethods: dedupeCapped(methods, 14),
    previousDecisions: dedupeCapped(previousDecisions, 6),
    knownConstraints: dedupeCapped(knownConstraints, 6),
    hasCode,
    latestCodeLanguage,
    latestCodePreview,
    turnCount: turns.length,
    lastAnswerWasClarify: answerLooksLikeClarifyOnly(lastAnswer),
    completedCategories: Array.from(new Set(completedCategories)),
  };
}

/**
 * Formats the extracted structured LLD design context into a compact,
 * high-signal consistency block injected into follow-up/continue LLD turns.
 */
export function formatLldDesignContextBlock(ctx: LldDesignContext): string {
  if (ctx.turnCount === 0) return "";

  const lines: string[] = [
    "LLD DESIGN CONTEXT (internal consistency anchor — preserve established decisions and never contradict them without explaining the delta):",
    `- Original problem: ${ctx.originalProblem}`,
  ];
  if (ctx.programmingLanguage) {
    lines.push(
      `- Selected programming language (Settings): ${ctx.programmingLanguage} — all classes, interfaces, enums, exceptions, concurrency, and tests must use ${ctx.programmingLanguage}.`,
    );
  }
  if (ctx.confirmedRequirements.length > 0) {
    lines.push(`- Confirmed requirements (interviewer): ${ctx.confirmedRequirements.join(" | ")}`);
  }
  if (ctx.knownConstraints.length > 0) {
    lines.push(`- Known constraints: ${ctx.knownConstraints.join(" | ")}`);
  }
  if (ctx.assumptions.length > 0) {
    lines.push(`- Working assumptions (candidate — update if interviewer overrides): ${ctx.assumptions.join(" | ")}`);
  }
  if (ctx.outOfScope.length > 0) {
    lines.push(`- Out of scope: ${ctx.outOfScope.join(" | ")}`);
  }
  if (ctx.domainEntities.length > 0) {
    lines.push(`- Established domain entities/classes/enums: ${ctx.domainEntities.join(", ")}`);
  }
  if (ctx.interfacesAbstractions.length > 0) {
    lines.push(`- Established interfaces/abstractions: ${ctx.interfacesAbstractions.join(", ")}`);
  }
  if (ctx.designPatternsUsed.length > 0) {
    lines.push(`- Design patterns already justified: ${ctx.designPatternsUsed.join(", ")}`);
  }
  if (ctx.importantMethods.length > 0) {
    lines.push(`- Established methods/signatures: ${ctx.importantMethods.join(", ")}`);
  }
  if (ctx.previousDecisions.length > 0) {
    lines.push(`- Previous design decisions: ${ctx.previousDecisions.join(" | ")}`);
  }
  if (ctx.hasCode) {
    lines.push(
      `- Existing implementation in thread: YES (${ctx.latestCodeLanguage || ctx.programmingLanguage || "session language"}). Modify/extend this existing implementation rather than inventing an unrelated rewrite.`,
    );
  }
  lines.push(
    "- Consistency check before answering: match confirmed requirements strictly (do not introduce unrequested entities/features), reuse established class/interface/method names, and if the interviewer changed a requirement, state what changed and update only the affected parts.",
  );
  return lines.join("\n");
}

// ── Universal 20-Category LLD Question Classifier ───────────────────────────

const CODE_REVIEW_RE =
  /\b(review (?:this|the|your) (?:code|implementation|design)|validate (?:this|the|your) code|find (?:bugs?|flaws?|issues?) in (?:this|the|your) (?:code|implementation)|code review|what(?:'s| is) wrong with (?:this|the|your) (?:code|implementation)|audit (?:this|the) code)\b/i;

const CODE_MODIFY_VERB_RE =
  /\b(modify|update|refactor|change|extend|rewrite|fix|patch|adapt|add .{0,45} to (?:the |your )?(?:code|class|method|implementation))\b/i;

const CODE_REQUEST_RE =
  /\b(implement(?:ation)?|write (?:the |a |some )?(?:full |complete |working |core )?(?:[a-z+#]{1,14}\s+)?(?:code|implementation|method|class|classes|service|logic|solution)|show (?:me )?(?:the )?(?:[a-z+#]{1,14}\s+)?(?:code|implementation)|code (?:it|this|that|the)|runnable code|working code|machine cod(?:e|ing) solution|unit tests?|write tests?|pseudocode)\b/i;

const FULL_IMPL_RE =
  /\b(complete (?:code|implementation|solution|working)|full (?:code|implementation|solution|working|end[- ]to[- ]end)|entire (?:code|implementation|system)|end[- ]to[- ]end (?:code|implementation)|from scratch|production[- ]ready code)\b/i;

const CONCURRENCY_RE =
  /\b(concurren(?:cy|t|tly)|thread[- ]?safe(?:ty)?|race condition|race\b|deadlock|simultaneous(?:ly)?|at the same time|same (?:spot|seat|room|book|copy|item|account|slot|elevator|key)|double[- ]?book(?:ing)?|two (?:vehicles?|users?|customers?|threads?|requests?|riders?|drivers?|buyers?)|multiple (?:threads?|users?|requests?|entrances?|gates?|terminals?)|lock(?:ing|s)?|mutex|semaphore|atomic(?:ity)?|optimistic|pessimistic|synchronized|compare[- ]and[- ]swap|\bcas\b|idempoten(?:t|cy))\b/i;

const EXCEPTION_FAILURE_RE =
  /\b(exception|error handling|failure(?:s)?|partial failure|rollback|roll back|compensat(?:e|ing|ion)|transact(?:ion|ional)|retry|retries|timeout|crash(?:es|ed|ing)?|breaks?\s+down|out of service|malfunction|fault(?:y)?|fail(?:s|ed|ing)? (?:mid|halfway|during|after)|invalid input|out of (?:cash|stock|inventory|change)|insufficient (?:funds|balance|cash|stock|seats)|cannot (?:dispense|complete|process|deliver|allocate|book)|payment fails?|network fails?|delivery fails?|fallback)\b/i;

const EDGE_CASE_RE =
  /\b(edge cases?|corner cases?|boundary (?:cases?|conditions?)|what if .{0,80}(?:empty|null|zero|negative|full|duplicate|expired|cancelled|canceled|missing|already|invalid|simultaneous|out of|exceeds|ties?|stalemate|checkmate|blocked))\b/i;

const DESIGN_PATTERN_RE =
  /\b(design patterns?|which pattern|what pattern|strateg(?:y|ies)|factory|abstract factory|observer|state pattern|decorator|adapter|builder pattern|singleton|command pattern|template method|chain of responsibility|repository pattern|pricing strateg|eviction polic|allocation strateg|scheduling strateg|matching strateg|split strateg|retry strateg)\b/i;

const SOLID_RE =
  /\b(solid\b|single responsibility|\bsrp\b|open[- ]closed|\bocp\b|liskov|\blsp\b|interface segregation|\bisp\b|dependency inversion|\bdip\b)\b/i;

const INTERFACE_ABSTRACTION_RE =
  /\b(interfaces?|abstract class(?:es)?|abstraction(?:s)?|contract(?:s)?|dependency injection|polymorphism|decoupl(?:e|ing)|inversion of control|protocol|trait)\b/i;

const CLASS_RELATIONSHIP_RE =
  /\b(relationships?|composition|aggregation|inheritance|association|uml|class diagram|cardinality|one[- ]to[- ]many|many[- ]to[- ]many|has[- ]a|is[- ]a|depends on|how do .{1,80} (?:relate|interact|connect)|\brelate(?:s)? to (?:each other|one another))\b/i;

const CLASS_RESPONSIBILITY_RE =
  /\b(responsibilit(?:y|ies)|what does .{1,35} (?:class|service|manager|controller) do|attributes?|fields?|properties|methods?|method signatures?|operations|cohesion|god class|who owns|which class (?:owns|handles|is responsible))\b/i;

const ENTITY_IDENTIFICATION_RE =
  /\b(what classes|which classes|list (?:the )?classes|core (?:classes|entities)|entit(?:y|ies)|enums?|value objects?|main classes|key classes|models? would you|objects? would you|classes would you (?:create|define|need|design|have))\b/i;

const DOMAIN_MODELLING_RE =
  /\b(domain model(?:ling|ing)?|object model|model (?:the )?(?:domain|states?|lifecycle)|state transition(?:s)?|lifecycle|state diagram)\b/i;

const WORKFLOW_RE =
  /\b(workflow|end[- ]to[- ]end flow|walk(?: me)? through (?:the )?(?:flow|booking|checkout|allocation|payment|settlement|borrowing|return|dispens|move|request)|how do(?:es)? .{1,40} (?:flow|work end to end|collaborate|interact step by step)|sequence of (?:calls|steps|operations)|business logic)\b/i;

const EXTENSIBILITY_RE =
  /\b(extensib(?:le|ility)|scalab(?:le|ility)|pluggable|future (?:requirements?|features?|types?)|add (?:a )?new (?:vehicle|spot|payment|channel|notification|rule|game|piece|pricing|eviction|discount|floor|elevator|currency|split|tier|vip|feature)|support (?:new|additional|more) (?:types?|channels?|modes?|strategies?|rules?)|how easy is it to (?:add|extend|change))\b/i;

const TRADEOFF_CHALLENGE_RE =
  /\b(trade[- ]?offs?|pros and cons|alternatives?|why (?:did you|would you) (?:use|choose|pick|prefer)|instead of|rather than|why not|what(?:'s| is) wrong with|is that really needed|isn't that over[- ]?engineering|why separate|challenge|drawback|limitation)\b/i;

const NFR_RE =
  /\b(non[- ]functional|\bnfrs?\b|availability|durability|consistency|latency|maintainability|testability|performance requirement)\b/i;

const FR_RE =
  /\b(functional requirements?|core features?|main use cases?|actors?|what should (?:the|this) system (?:do|support))\b/i;

const CLARIFICATION_ANSWER_RE =
  /^(?:yes|yeah|yep|yup|no|nope|correct|right|sure|ok|okay|go ahead|proceed|continue|sounds good|that works|assume|let'?s|only|we (?:only |just )?(?:need|want|support)|support|keep it|skip|ignore|no need)\b/i;

const CLARIFY_ASK_RE =
  /\b(clarif(?:y|ication)|assumptions?|in scope|out of scope|scope)\b/i;

/** Hard engineering complexity signals (never based on prompt length alone). */
export function detectLldComplexitySignals(
  question: string,
  designContext?: LldDesignContext,
): string[] {
  const q = question.toLowerCase();
  const signals: string[] = [];

  if (/\bstate machines?\b|\bstate transitions?\b/.test(q)) signals.push("state_machine");
  if (/\bdeadlock\b/.test(q)) signals.push("deadlock");
  if (/\bdistributed\b/.test(q) && /\b(concurr|lock|transaction|idempoten|rate limit)\b/.test(q)) {
    signals.push("distributed_concurrency");
  }
  if (/\boptimistic\b/.test(q) && /\bpessimistic\b/.test(q)) {
    signals.push("optimistic_vs_pessimistic");
  }
  if (/\b(race|double[- ]?book|same (?:spot|seat|room|book|item)|simultaneous)\b/.test(q) && /\b(implement|code|lock|mutex|atomic|prevent|solve)\b/.test(q)) {
    signals.push("race_condition_impl");
  }
  if (/\b(rollback|compensat|transact|partial failure)\b/.test(q) && /\b(implement|code|concurr|lock|idempoten|payment|booking|atm)\b/.test(q)) {
    signals.push("transactional_failure");
  }
  if (FULL_IMPL_RE.test(q) && (CONCURRENCY_RE.test(q) || /\bstate\b/.test(q))) {
    signals.push("complex_full_implementation");
  }
  if (
    designContext?.hasCode &&
    CODE_MODIFY_VERB_RE.test(q) &&
    CONCURRENCY_RE.test(q)
  ) {
    signals.push("concurrent_code_modification");
  }

  return Array.from(new Set(signals));
}

function mapCategoryToModelStage(
  category: LldQuestionCategory,
  question: string,
  secondary: LldQuestionCategory[],
): LldModelStage {
  switch (category) {
    case "problem_understanding":
    case "requirement_clarification":
    case "functional_requirements":
      return "requirements";
    case "non_functional_requirements":
      return CONCURRENCY_RE.test(question) || secondary.includes("concurrency_thread_safety")
        ? "concurrency"
        : "requirements";
    case "entity_class_identification":
    case "domain_modelling":
      return /\bstate machine\b/i.test(question) ? "relationships" : "entities";
    case "class_responsibilities":
    case "class_relationships":
    case "interface_abstraction_design":
    case "business_logic_workflows":
      return "relationships";
    case "solid_principles":
    case "design_patterns":
    case "extensibility_scalability":
    case "design_tradeoffs":
    case "edge_cases":
      return secondary.includes("concurrency_thread_safety") ? "concurrency" : "patterns";
    case "concurrency_thread_safety":
    case "exception_failure_handling":
      return "concurrency";
    case "code_implementation":
    case "code_modification_followup":
    case "code_review_validation":
      return "code";
  }
}

/**
 * Classifies an incoming LLD question into the most appropriate of the 20
 * universal LLD categories using current question, turn type, conversation
 * history, and extracted design context.
 */
export function classifyLldQuestionCategory(input: {
  question: string;
  conversationContext?: string;
  turn?: PhasedInterviewTurn;
  designContext?: LldDesignContext;
}): LldTurnClassification {
  const q = input.question.trim();
  const ctx =
    input.designContext ??
    extractLldDesignContext({
      question: q,
      conversationContext: input.conversationContext,
    });
  const hasHistory = ctx.turnCount > 0 || Boolean(input.conversationContext?.trim());
  const complexitySignals = detectLldComplexitySignals(q, ctx);
  const isFullImplementationRequest = FULL_IMPL_RE.test(q);
  const isDesignChallenge = TRADEOFF_CHALLENGE_RE.test(q);

  // Brand-new LLD problem (stage 1)
  if (!hasHistory || input.turn === "first_clarify") {
    return {
      category: "problem_understanding",
      secondaryCategories: [],
      modelStage: "requirements",
      expectsCode: false,
      isFullImplementationRequest,
      isDesignChallenge: false,
      isClarificationAnswer: false,
      complexitySignals,
    };
  }

  const secondary: LldQuestionCategory[] = [];
  if (CONCURRENCY_RE.test(q)) secondary.push("concurrency_thread_safety");
  if (EXCEPTION_FAILURE_RE.test(q)) secondary.push("exception_failure_handling");
  if (EDGE_CASE_RE.test(q)) secondary.push("edge_cases");
  if (DESIGN_PATTERN_RE.test(q)) secondary.push("design_patterns");
  if (SOLID_RE.test(q)) secondary.push("solid_principles");
  if (INTERFACE_ABSTRACTION_RE.test(q)) secondary.push("interface_abstraction_design");
  if (CLASS_RELATIONSHIP_RE.test(q)) secondary.push("class_relationships");
  if (EXTENSIBILITY_RE.test(q)) secondary.push("extensibility_scalability");
  if (TRADEOFF_CHALLENGE_RE.test(q)) secondary.push("design_tradeoffs");

  const wantsCodeReview = CODE_REVIEW_RE.test(q);
  const wantsCodeModify =
    (ctx.hasCode &&
      (CODE_MODIFY_VERB_RE.test(q) ||
        /\b(can you implement (?:it|that|this)|now implement (?:it|that|this)|update (?:it|the code|this)|add (?:it|that|locking|retries|support) to)\b/i.test(
          q,
        ))) ||
    /\b(modify|refactor|update|change) (?:the |your )?(?:code|method|class|implementation)\b/i.test(q);
  const wantsCode = CODE_REQUEST_RE.test(q) || wantsCodeModify;

  // Short interviewer reply answering candidate's clarifying questions
  const isClarificationAnswer =
    !wantsCode &&
    !wantsCodeReview &&
    q.length <= 220 &&
    (CLARIFICATION_ANSWER_RE.test(q) ||
      (ctx.lastAnswerWasClarify &&
        !/\?/.test(q) &&
        !ENTITY_IDENTIFICATION_RE.test(q) &&
        !CLASS_RELATIONSHIP_RE.test(q) &&
        !DESIGN_PATTERN_RE.test(q) &&
        !CONCURRENCY_RE.test(q)));

  let category: LldQuestionCategory;

  if (wantsCodeReview) {
    category = "code_review_validation";
  } else if (wantsCodeModify) {
    category = "code_modification_followup";
  } else if (wantsCode) {
    category = "code_implementation";
  } else if (CONCURRENCY_RE.test(q)) {
    category = "concurrency_thread_safety";
  } else if (EXCEPTION_FAILURE_RE.test(q)) {
    category = "exception_failure_handling";
  } else if (TRADEOFF_CHALLENGE_RE.test(q) && !SOLID_RE.test(q)) {
    category = "design_tradeoffs";
  } else if (SOLID_RE.test(q)) {
    category = "solid_principles";
  } else if (DESIGN_PATTERN_RE.test(q)) {
    category = "design_patterns";
  } else if (CLASS_RELATIONSHIP_RE.test(q)) {
    category = "class_relationships";
  } else if (INTERFACE_ABSTRACTION_RE.test(q)) {
    category = "interface_abstraction_design";
  } else if (ENTITY_IDENTIFICATION_RE.test(q)) {
    category = "entity_class_identification";
  } else if (CLASS_RESPONSIBILITY_RE.test(q)) {
    category = "class_responsibilities";
  } else if (DOMAIN_MODELLING_RE.test(q)) {
    category = "domain_modelling";
  } else if (WORKFLOW_RE.test(q)) {
    category = "business_logic_workflows";
  } else if (EDGE_CASE_RE.test(q)) {
    category = "edge_cases";
  } else if (EXTENSIBILITY_RE.test(q)) {
    category = "extensibility_scalability";
  } else if (NFR_RE.test(q)) {
    category = "non_functional_requirements";
  } else if (FR_RE.test(q)) {
    category = "functional_requirements";
  } else if (isClarificationAnswer || CLARIFY_ASK_RE.test(q)) {
    category = "requirement_clarification";
  } else if (input.turn === "continue") {
    // Natural progression when interviewer says "go ahead / next"
    if (ctx.hasCode) {
      category = "concurrency_thread_safety";
    } else if (ctx.completedCategories.includes("design_patterns")) {
      category = "code_implementation";
    } else if (ctx.completedCategories.includes("class_relationships")) {
      category = "design_patterns";
    } else if (ctx.completedCategories.includes("entity_class_identification")) {
      category = "class_relationships";
    } else {
      category = "entity_class_identification";
    }
  } else {
    category = "domain_modelling";
  }

  const expectsCode =
    category === "code_implementation" ||
    category === "code_modification_followup" ||
    category === "code_review_validation";

  const filteredSecondary = secondary.filter((c) => c !== category);
  const modelStage = mapCategoryToModelStage(category, q, filteredSecondary);

  return {
    category,
    secondaryCategories: filteredSecondary,
    modelStage,
    expectsCode,
    isFullImplementationRequest,
    isDesignChallenge,
    isClarificationAnswer,
    complexitySignals,
  };
}

// ── Dynamic Language Idioms (no hardcoded Python default) ───────────────────

export function buildLldLanguageGuidance(codeLanguage?: string): string {
  const lang = codeLanguage?.trim();
  if (!lang) {
    return "Use the programming language configured in Settings for all classes, interfaces, enums, exceptions, concurrency primitives, and tests. Do not default to Python on your own if another language is configured.";
  }
  const fence = codeLanguageFenceTag(lang);
  const key = lang.toLowerCase();

  let idiom =
    "Use idiomatic classes/types, interfaces/abstractions, enums, exception handling, and native synchronization primitives.";
  if (key === "java") {
    idiom =
      "Use Java interfaces, enums, typed exceptions, constructors/DI, and Java concurrency primitives (`ReentrantLock`, `synchronized`, `ConcurrentHashMap`, `Atomic*`) when thread safety is required.";
  } else if (key === "typescript") {
    idiom =
      "Use TypeScript interfaces, enums or union types, strict typing, custom Error subclasses, and explicit async mutex/queue or atomic check notes when concurrency is discussed.";
  } else if (key === "javascript") {
    idiom =
      "Use ES6 classes, frozen enum objects, custom Error subclasses, JSDoc/clear contracts, and explicit async mutex/queue or single-threaded atomicity notes when concurrency is discussed.";
  } else if (key === "python") {
    idiom =
      "Use Python `abc.ABC`/`Protocol`, `enum.Enum`, `@dataclass`/typed classes, custom `Exception` subclasses, and `threading.Lock`/`RLock` or `asyncio.Lock` when thread safety is required.";
  } else if (key === "c#") {
    idiom =
      "Use C# `interface`, `enum`, typed exceptions, constructor DI, and `lock`/`SemaphoreSlim`/`ConcurrentDictionary` when thread safety is required.";
  } else if (key === "c++") {
    idiom =
      "Use C++ abstract base classes (pure virtual interfaces), `enum class`, RAII/smart pointers, standard exceptions, and `std::mutex`/`std::lock_guard`/`std::atomic` when thread safety is required.";
  } else if (key.includes("go")) {
    idiom =
      "Use Go interfaces, structs, typed `iota` enums, explicit `error` returns, and `sync.Mutex`/`sync.RWMutex`/`sync/atomic` when thread safety is required.";
  } else if (key === "rust") {
    idiom =
      "Use Rust traits, enums, structs, `Result<T, E>` custom error types, and `Mutex`/`RwLock`/`Arc`/`Atomic*` when thread safety is required.";
  } else if (key === "kotlin") {
    idiom =
      "Use Kotlin interfaces, `enum class`/`sealed class`, data classes, typed exceptions, and `ReentrantLock`/`Mutex`/`ConcurrentHashMap` when thread safety is required.";
  } else if (key === "swift") {
    idiom =
      "Use Swift protocols, enums, classes/actors, typed `Error` enums, and `actor`/`NSLock` when thread safety is required.";
  }

  return `LLD CODE LANGUAGE (Settings): ${lang} (\`\`\`${fence}\`\`\`). All classes, interfaces, enums, services, exceptions, concurrency primitives, and tests MUST be in ${lang}. ${idiom}`;
}

// ── Category-Specific LLD Guidance Builder ──────────────────────────────────

const LLD_CODE_QUALITY_AND_REVIEW_BLOCK = `CODE QUALITY & INTERNAL TECHNICAL SELF-REVIEW (mandatory before finishing this reply):
- Write working, implementation-quality code in the Settings CODE LANGUAGE — never pseudocode, never stubbed TODO/pass/UnsupportedOperationException placeholders for core logic.
- Match the established requirements, domain entities, interfaces, relationships, and method signatures from LLD DESIGN CONTEXT. Do not silently introduce unrequested entity types or bypass agreed interfaces.
- Scope: if core implementation or a single method/modification was asked, implement clean working core functionality without enterprise boilerplate; if a complete implementation was asked, include core types, enums, justified interfaces, business workflows, validation, exception handling, and minimal verification/usage example.
- Strict truthfulness:
  - Do NOT claim thread safety unless actual locking, mutex, synchronization, or atomic/CAS operations are implemented in the code.
  - Do NOT claim transactional guarantees unless actual rollback/compensation or transaction boundary logic is implemented.
  - Do NOT claim idempotency unless repeated request keys/IDs are actually tracked and deduplicated in the code.
  - Do NOT claim a feature is supported if the code does not implement it; state any in-memory/scope limitation plainly.
- Internal pre-return review: verify (1) requirements match, (2) class design & relationships match, (3) every referenced class/method/import is defined, (4) method signatures are consistent, (5) syntax is valid in the selected language, (6) edge cases & exception paths are handled, (7) concurrency/idempotency claims match the code. Fix any defect before responding.`;

/**
 * Produces focused, category-specific instructions for an LLD turn so small
 * conceptual follow-ups stay tight and coding/concurrency turns stay rigorous.
 */
export function buildLldCategoryFocusBlock(input: {
  classification: LldTurnClassification;
  designContext: LldDesignContext;
  codeLanguage?: string;
}): string {
  const { classification, designContext, codeLanguage } = input;
  const langLine = buildLldLanguageGuidance(codeLanguage || designContext.programmingLanguage);

  switch (classification.category) {
    case "problem_understanding":
      return `CATEGORY FOCUS (Problem Understanding & Requirement Clarification):
- Identify what the system needs to do and the main actors/flows.
- Ask ONLY 1–2 high-impact clarifying questions whose answers materially change the classes or business rules.
- Where details are unspecified, briefly suggest reasonable assumptions and clearly distinguish confirmed facts from assumptions.
- Do NOT invent interviewer answers, do NOT list classes/UML/patterns/code yet.`;

    case "requirement_clarification":
      return `CATEGORY FOCUS (Requirement Clarification / Confirmed Constraints):
- Lock in the interviewer's confirmed requirements and constraints without repeating the whole prompt.
- Clearly distinguish newly confirmed requirements from any remaining working assumptions.
- If enough scope is now clear, concisely propose the core domain entities/classes as the natural next step — do NOT dump full code or re-ask answered questions.`;

    case "functional_requirements":
      return `CATEGORY FOCUS (Functional Requirements):
- State the prioritized core functional flows, actors, and business rules for THIS problem.
- Distinguish confirmed requirements from assumptions and note what is intentionally out of scope.
- Do NOT jump into full class diagrams or code unless asked.`;

    case "non_functional_requirements":
      return `CATEGORY FOCUS (Non-Functional Requirements):
- Cover only the NFRs that materially shape the object-oriented design (such as thread safety/consistency, extensibility, maintainability, testability, or low-latency in-memory operations).
- Do NOT drift into distributed HLD infrastructure (sharding, CDNs, multi-region) unless the interviewer explicitly asked.`;

    case "domain_modelling":
    case "entity_class_identification":
      return `CATEGORY FOCUS (Domain Modelling & Entity / Class Identification):
- Identify only the domain entities, value objects, enums, and services that THIS problem actually needs, strictly respecting confirmed requirements (do not invent unrequested entity types).
- For each important type, briefly state its responsibility, key attributes, and primary methods.
- Avoid trivial noun-to-class bloat and avoid a single god class. Keep code out unless asked.`;

    case "class_responsibilities":
      return `CATEGORY FOCUS (Class Responsibilities):
- Detail the exact responsibilities, attributes, key methods, and dependencies for the asked class(es) in the established design.
- Keep separation of concerns clear (SRP) and reuse established class names from LLD DESIGN CONTEXT.`;

    case "class_relationships":
      return `CATEGORY FOCUS (Class Relationships):
- Explain the real OOP relationships between the established classes (composition, aggregation, association, inheritance, dependency injection) and their cardinality.
- Prefer composition over forced inheritance; justify every relationship from the actual business requirements. A compact text diagram is welcome when helpful.`;

    case "interface_abstraction_design":
      return `CATEGORY FOCUS (Interface & Abstraction Design):
- Define only the interfaces/abstractions that genuinely decouple volatile policies or external dependencies in THIS design, using idioms of ${codeLanguage || designContext.programmingLanguage || "the Settings language"}.
- State the contract methods and why concrete classes depend on the abstraction instead of concrete implementations.`;

    case "solid_principles":
      return `CATEGORY FOCUS (SOLID Principles):
- Explain ONLY the SOLID principles that concretely improve THIS established design (SRP, OCP, LSP, ISP, DIP) with direct references to the existing classes/interfaces.
- Do not recite textbook definitions disconnected from this problem.`;

    case "design_patterns":
      return `CATEGORY FOCUS (Design Patterns):
- Recommend a pattern (Strategy, Factory, Abstract Factory, State, Observer, Decorator, Adapter, Builder, Singleton, Command, Template Method, etc.) ONLY where it solves a real design problem in THIS system.
- Structure: direct choice → why it fits THIS design → how it connects to existing classes/interfaces → trade-off or simpler alternative. Never force patterns just to sound sophisticated.`;

    case "business_logic_workflows":
      return `CATEGORY FOCUS (Business Logic & Core Workflows):
- Walk through how the established objects collaborate step-by-step for the asked workflow(s), referencing real class and method names, state transitions, and validation boundaries.`;

    case "concurrency_thread_safety":
      return `CATEGORY FOCUS (Concurrency & Thread Safety):
- Base the concurrency solution directly on the ESTABLISHED classes and methods in LLD DESIGN CONTEXT.
- Explain the exact race condition, the lock granularity or atomic/CAS/optimistic-locking mechanism in ${codeLanguage || designContext.programmingLanguage || "the Settings language"}, deadlock prevention (e.g., lock ordering) when multiple resources are involved, and the trade-off.
- Explicitly distinguish in-process locking from distributed/multi-instance locking. Never claim thread safety without naming or implementing the real synchronization mechanism.`;

    case "exception_failure_handling":
      return `CATEGORY FOCUS (Exception & Failure Handling):
- Address the concrete failure modes for THIS system (invalid input, missing entities, resource exhaustion, partial failures, rollback/compensation, retries, idempotency, dependency errors).
- Show how the established classes validate inputs, surface typed exceptions/errors, and keep object state consistent on failure.`;

    case "edge_cases":
      return `CATEGORY FOCUS (Edge Cases):
- Prioritize only the edge cases that materially affect THIS design or the interviewer's question (duplicates, concurrent calls, boundary values, empty/full states, invalid state transitions, partial failures).
- Explain how the existing classes handle each case — do not dump an unrelated generic checklist.`;

    case "extensibility_scalability":
      return `CATEGORY FOCUS (Extensibility & Evolution):
- Show concretely how the existing classes and interfaces accommodate the new requirement or future extension with minimal modification (OCP).
- If an existing interface or class needs to change, state the exact impact and trade-off honestly.`;

    case "design_tradeoffs":
      return `CATEGORY FOCUS (Design Trade-offs / Decision Challenge):
- Structure: direct answer → technical reasoning → concrete impact on the existing design → trade-off or limitation.
- If the interviewer challenged an earlier choice, evaluate it objectively: if the weakness is real, acknowledge it and show the targeted fix; if the original choice holds, defend it with concrete reasoning.`;

    case "code_implementation":
      return `CATEGORY FOCUS (Code Implementation — ${classification.isFullImplementationRequest ? "Complete Relevant Solution" : "Working Core Implementation"}):
${langLine}
- Prioritize actual working code in ${codeLanguage || designContext.programmingLanguage || "the Settings language"} and keep spoken explanation brief (key decisions, complexity/edge cases only).
${LLD_CODE_QUALITY_AND_REVIEW_BLOCK}`;

    case "code_modification_followup":
      return `CATEGORY FOCUS (Incremental Code Modification Follow-Up):
${langLine}
- PRESERVE the existing classes, design, and code in LLD DESIGN CONTEXT. Modify or extend ONLY the affected classes/methods rather than regenerating an unrelated solution from scratch.
- Briefly state the impact of the change on existing classes, callers, or earlier design decisions before/after the updated code.
${LLD_CODE_QUALITY_AND_REVIEW_BLOCK}`;

    case "code_review_validation":
      return `CATEGORY FOCUS (Code Review & Technical Validation):
${langLine}
- Audit the existing code against requirements, class design consistency, edge cases, concurrency/locking correctness, exception paths, and SOLID principles.
- Point out real bugs or unsupported claims directly and provide the corrected code section.
${LLD_CODE_QUALITY_AND_REVIEW_BLOCK}`;
  }
}

// ── Deterministic Static & Consistency Code Validation ──────────────────────

const MOCK_INTERVIEW_ARTIFACT_RE =
  /\b(?:strong\s+hire|no\s+hire|lean\s+hire|borderline\s+hire|hiring\s+decision|candidate\s+evaluation|scorecard)\b|^\s*(?:interviewer|candidate)\s*:/im;

const STUB_CODE_RE =
  /\b(?:TODO|FIXME|NotImplementedError|UnsupportedOperationException|unimplemented!\(\)|todo!\(\))\b|\/\/\s*(?:implement|logic goes|add logic|handle here)\b|#\s*(?:implement|logic goes|add logic|todo)\b|^\s*pass\s*(?:#.*)?$/m;

const CLAIMS_CONCURRENCY_RE =
  /\b(thread[- ]?safe(?:ty)?|race[- ]?free|prevents?\s+(?:race\s+conditions?|double[- ]?booking|two\s+\w+\s+from\s+getting\s+the\s+same)|concurrently\s+safe|synchronized\s+access|atomic(?:ally)?\s+(?:allocat|reserv|book|deduct|updat|check)|mutex\s+lock(?:s|ing)?|pessimistic\s+lock(?:ing)?|optimistic\s+lock(?:ing)?)\b/i;

const REAL_CONCURRENCY_CODE_RE =
  /\b(synchronized|ReentrantLock|ReadWriteLock|StampedLock|Semaphore|SemaphoreSlim|Mutex|RWMutex|RwLock|std::mutex|lock_guard|unique_lock|scoped_lock|threading\.Lock|threading\.RLock|asyncio\.Lock|AtomicInteger|AtomicLong|AtomicBoolean|AtomicReference|AtomicU\d+|AtomicI\d+|AtomicBool|sync\/atomic|CompareAndSwap|compareAndSet|compare_exchange|ConcurrentHashMap|ConcurrentDictionary|ConcurrentSkipListMap|BlockingQueue|Channel|Monitor\.Enter|lock\s*\(|\.\s*acquire\s*\(|\.\s*lock\s*\(|actor\s+[A-Z]|@Synchronized|version\s*(!==|!=|===|==)|expectedVersion|compareAndUpdate|with\s+self\._?lock)\b/i;

const CLAIMS_TRANSACTION_RE =
  /\b(transactional(?:ly)?|atomic\s+rollback|rolls?\s+back\s+(?:the\s+)?(?:transaction|changes?|state)|compensating\s+transaction)\b/i;

const REAL_TRANSACTION_CODE_RE =
  /\b(rollback|roll_back|compensat|revert|restore|undo|beginTransaction|commit|@Transactional|catch\s*\(|except\b|rescue\b|defer\s+func)\b/i;

const CLAIMS_IDEMPOTENCY_RE =
  /\b(idempoten(?:t|cy)|safely\s+handles?\s+duplicate\s+requests?|deduplicat(?:es?|ing)\s+repeated\s+requests?)\b/i;

const REAL_IDEMPOTENCY_CODE_RE =
  /\b(idempoten\w*|requestId|request_id|transactionId|transaction_id|processedIds|processed_ids|seenRequests|seen_requests|dedup\w*|putIfAbsent|computeIfAbsent|alreadyProcessed|already_processed|processedKeys|processed_keys)\b/i;

const BRACE_LANGUAGES = new Set([
  "java",
  "javascript",
  "js",
  "typescript",
  "ts",
  "csharp",
  "cs",
  "c#",
  "cpp",
  "c++",
  "c",
  "go",
  "golang",
  "rust",
  "rs",
  "kotlin",
  "kt",
  "swift",
  "php",
  "dart",
]);

function normalizeFenceLang(tag: string): string {
  const t = tag.trim().toLowerCase();
  if (!t) return "";
  const map: Record<string, string> = {
    py: "python",
    python3: "python",
    ts: "typescript",
    js: "javascript",
    cs: "csharp",
    "c#": "csharp",
    "c++": "cpp",
    cxx: "cpp",
    golang: "go",
    rs: "rust",
    kt: "kotlin",
    rb: "ruby",
  };
  return map[t] ?? t;
}

function hasBalancedBraces(code: string): boolean {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < code.length; i++) {
    const ch = code[i]!;
    const next = code[i + 1] ?? "";
    const prev = code[i - 1] ?? "";

    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inSingle) {
      if (ch === "'" && prev !== "\\") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '"' && prev !== "\\") inDouble = false;
      continue;
    }
    if (inBacktick) {
      if (ch === "`" && prev !== "\\") inBacktick = false;
      continue;
    }

    if (ch === "/" && next === "/") {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === "`") {
      inBacktick = true;
      continue;
    }
    if (ch === "{") depth++;
    if (ch === "}") {
      depth--;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

/**
 * Extracts explicit "only X and Y" / "no Z" constraints from confirmed
 * interviewer requirements to detect silent scope drift (e.g. confirmed "only
 * cars and bikes" but code silently introduces Truck).
 */
function detectScopeDriftInCode(
  code: string,
  spoken: string,
  designContext?: LldDesignContext,
): string | null {
  if (!designContext) return null;
  const reqText = [
    ...designContext.confirmedRequirements,
    ...designContext.knownConstraints,
    ...designContext.outOfScope,
  ].join(" ");
  if (!reqText) return null;

  // Explicit exclusion check: "no <thing>" or "without <thing>" or "not <thing>"
  const excludedMatches = reqText.matchAll(
    /\b(?:no|without|exclude|excluding|not\s+supporting)\s+([a-z]{3,20}s?)\b/gi,
  );
  for (const m of excludedMatches) {
    const raw = (m[1] ?? "").toLowerCase();
    const singular = raw.endsWith("s") && raw.length > 4 ? raw.slice(0, -1) : raw;
    if (/^(need|payment|more|other|extra|external|distributed|database|persistence|auth|ui)$/.test(singular)) {
      continue;
    }
    const enumOrClassRe = new RegExp(`\\b(?:${singular.toUpperCase()}|class\\s+${singular}\\b)`, "i");
    if (enumOrClassRe.test(code) && !new RegExp(`\\bnot\\b.{0,20}\\b${singular}`, "i").test(spoken)) {
      return `Code introduces "${singular}" even though requirements excluded it.`;
    }
  }

  // "only cars and bikes" → check if code enum/class sneaks in TRUCK/BUS/VAN
  const onlyVehicles = reqText.match(/\bonly\s+(cars?\s+and\s+bikes?|bikes?\s+and\s+cars?)\b/i);
  if (onlyVehicles) {
    const forbiddenVehicle = code.match(/\b(TRUCK|BUS|VAN|class\s+Truck|class\s+Bus)\b/);
    if (forbiddenVehicle && !/\b(future|extensib|later|if we add)\b/i.test(spoken)) {
      return `Confirmed requirements specify cars and bikes only, but code introduces "${forbiddenVehicle[1]}".`;
    }
  }

  return null;
}

/**
 * Fast, deterministic technical & consistency validator for LLD responses.
 * Runs in <1ms with zero API cost.
 */
export function validateLldResponse(input: {
  answerText: string;
  codeLanguage?: string;
  classification: LldTurnClassification;
  designContext?: LldDesignContext;
}): LldValidationReport {
  const { answerText, classification, designContext } = input;
  const issues: LldValidationIssue[] = [];
  const { spoken } = splitSpokenAndCode(answerText);
  const fencedBlocks = extractFencedCodeWithLang(answerText);
  const combinedCode = fencedBlocks.map((b) => b.code).join("\n\n");

  // 1. Real-time assistant guardrail — never emit mock-interview artifacts
  if (MOCK_INTERVIEW_ARTIFACT_RE.test(answerText)) {
    issues.push({
      code: "MOCK_INTERVIEW_ARTIFACT",
      severity: "critical",
      message: "Response contains mock-interview dialogue or hiring scorecard labels.",
    });
  }

  // 2. Unclosed code fence (truncated generation)
  const fenceCount = (answerText.match(/```/g) ?? []).length;
  if (fenceCount % 2 !== 0) {
    issues.push({
      code: "UNCLOSED_CODE_FENCE",
      severity: "critical",
      message: "Generated code block is truncated / unclosed.",
    });
  }

  // 3. Language compliance check against Settings
  const expectedLang = (input.codeLanguage || designContext?.programmingLanguage || "").trim();
  const expectedTag = expectedLang ? normalizeFenceLang(codeLanguageFenceTag(expectedLang)) : "";
  if (expectedTag && fencedBlocks.length > 0) {
    for (const block of fencedBlocks) {
      const actualTag = normalizeFenceLang(block.lang);
      // Allow plain text / ascii / uml diagrams in non-code fences
      if (actualTag && actualTag !== "text" && actualTag !== "txt" && actualTag !== "uml" && actualTag !== "mermaid" && actualTag !== expectedTag) {
        issues.push({
          code: "WRONG_LANGUAGE",
          severity: "critical",
          message: `Expected code in ${expectedLang} (${expectedTag}), but found a \`${block.lang}\` fence.`,
        });
        break;
      }
      if (!actualTag && expectedTag !== "python" && /\bdef\s+\w+\s*\(\s*self\b/.test(block.code)) {
        issues.push({
          code: "WRONG_LANGUAGE",
          severity: "critical",
          message: `Expected code in ${expectedLang}, but unfenced code uses Python syntax.`,
        });
        break;
      }
    }
  }

  // 4. Balanced delimiters check for brace-delimited languages
  for (const block of fencedBlocks) {
    const tag = normalizeFenceLang(block.lang || expectedTag);
    if (BRACE_LANGUAGES.has(tag) && block.code.length > 20 && !hasBalancedBraces(block.code)) {
      issues.push({
        code: "UNBALANCED_DELIMITERS",
        severity: "critical",
        message: `Unbalanced curly braces detected in ${tag} code block.`,
      });
      break;
    }
  }

  // 5. Unimplemented stub check when code was requested
  if (classification.expectsCode && combinedCode && STUB_CODE_RE.test(combinedCode)) {
    issues.push({
      code: "UNIMPLEMENTED_STUB",
      severity: "critical",
      message: "Generated implementation contains TODO/placeholder/unimplemented stubs.",
    });
  }

  // 6. Claim vs implementation truthfulness (concurrency, transactions, idempotency)
  if (combinedCode) {
    const fullClaimText = `${spoken}\n${combinedCode}`;
    if (CLAIMS_CONCURRENCY_RE.test(spoken) && !REAL_CONCURRENCY_CODE_RE.test(combinedCode)) {
      issues.push({
        code: "UNSUPPORTED_CONCURRENCY_CLAIM",
        severity: "critical",
        message:
          "Explanation claims thread safety / race prevention, but the code has no locking, synchronization, atomic, or optimistic-version primitive.",
      });
    }
    if (CLAIMS_TRANSACTION_RE.test(spoken) && !REAL_TRANSACTION_CODE_RE.test(combinedCode)) {
      issues.push({
        code: "UNSUPPORTED_TRANSACTION_CLAIM",
        severity: "warning",
        message:
          "Explanation claims transactional rollback, but the code implements no rollback, compensation, or failure-revert path.",
      });
    }
    if (CLAIMS_IDEMPOTENCY_RE.test(fullClaimText) && !REAL_IDEMPOTENCY_CODE_RE.test(combinedCode)) {
      issues.push({
        code: "UNSUPPORTED_IDEMPOTENCY_CLAIM",
        severity: "critical",
        message:
          "Response claims idempotency / duplicate-request handling, but the code does not track or deduplicate request/idempotency keys.",
      });
    }

    // 7. Scope consistency against confirmed requirements
    const scopeDrift = detectScopeDriftInCode(combinedCode, spoken, designContext);
    if (scopeDrift) {
      issues.push({
        code: "SCOPE_CONSISTENCY_VIOLATION",
        severity: "critical",
        message: scopeDrift,
      });
    }

    // 8. Code modification follow-up should reference established design classes
    if (
      classification.category === "code_modification_followup" &&
      designContext &&
      designContext.domainEntities.length > 0
    ) {
      const mentionsAnyEstablished = designContext.domainEntities.some((entity) =>
        new RegExp(`\\b${entity}\\b`).test(combinedCode),
      );
      if (!mentionsAnyEstablished) {
        issues.push({
          code: "MISSING_ESTABLISHED_DESIGN",
          severity: "warning",
          message: `Code modification does not reference any established class (${designContext.domainEntities.slice(0, 5).join(", ")}).`,
        });
      }
    }
  }

  const hasCritical = issues.some((i) => i.severity === "critical");
  const codeLineCount = combinedCode ? combinedCode.split(/\r?\n/).length : 0;
  const complexCode =
    classification.expectsCode &&
    codeLineCount >= 40 &&
    (classification.isFullImplementationRequest ||
      classification.complexitySignals.length >= 2 ||
      classification.secondaryCategories.includes("concurrency_thread_safety"));

  return {
    ok: !hasCritical,
    issues,
    needsIndependentReview: hasCritical || complexCode,
  };
}

// ── Independent Code-Review / Validation Orchestration ──────────────────────

export type LldValidatorModelIds = {
  terraModel: string;
  kimiModel: string;
  haikuModel: string;
  solModel: string;
  sonnetModel: string;
};

/**
 * Decides whether an independent validation model call is justified.
 * NEVER triggers on small conceptual follow-ups, requirement clarifications,
 * entity lists, or simple explanations — only on complex code or critical
 * validation defects.
 */
export function shouldRunLldIndependentValidation(input: {
  classification: LldTurnClassification;
  validationReport: LldValidationReport;
  answerText: string;
}): boolean {
  const { classification, validationReport, answerText } = input;
  const hasCode = /```[\s\S]*```/.test(answerText) || /```/.test(answerText);

  // Critical mock-interview or code defect always justifies repair
  if (validationReport.issues.some((i) => i.severity === "critical")) {
    return true;
  }

  // Non-code conceptual turns NEVER pay for independent code validation
  if (!classification.expectsCode && !hasCode) {
    return false;
  }

  return validationReport.needsIndependentReview;
}

/**
 * Picks an independent validation model from existing configured aliases —
 * different from the generator model, without hardcoding new provider IDs.
 */
export function selectLldValidatorModel(
  generatorModel: string,
  ids: LldValidatorModelIds,
): { primary: string; backup: string } {
  const gen = generatorModel.trim().toLowerCase();
  // If generated by Moonshot Kimi or Anthropic Sonnet/Haiku → validate with OpenAI Terra (backup Sol)
  if (gen.includes("kimi") || gen.includes("claude") || gen.includes("sonnet") || gen.includes("haiku")) {
    return { primary: ids.terraModel, backup: ids.solModel };
  }
  // If generated by OpenAI (Terra / Luna / Sol) → validate with Moonshot Kimi (backup Haiku)
  return { primary: ids.kimiModel, backup: ids.haikuModel };
}

/**
 * Builds a concise, strict review-and-repair prompt for the independent
 * validation model. Returns ONLY the repaired candidate answer (never meta-commentary).
 */
export function buildLldValidationReviewMessages(input: {
  question: string;
  draftAnswer: string;
  codeLanguage?: string;
  designContext: LldDesignContext;
  validationReport: LldValidationReport;
}): Array<{ role: "system" | "user"; content: string }> {
  const lang = input.codeLanguage || input.designContext.programmingLanguage || "the configured language";
  const issueLines =
    input.validationReport.issues.length > 0
      ? input.validationReport.issues.map((i) => `- [${i.severity.toUpperCase()} ${i.code}] ${i.message}`).join("\n")
      : "- Verify full technical correctness, design consistency, syntax, imports, edge cases, exception handling, and concurrency/idempotency truthfulness.";

  const contextBlock = formatLldDesignContextBlock(input.designContext);

  return [
    {
      role: "system",
      content: `You are an independent senior staff engineer validating a live LLD interview answer before it is shown to the candidate.
Review the draft answer strictly for:
1. Consistency with the confirmed requirements and established class design (do not introduce unrequested entities or contradict prior decisions).
2. Exact compliance with the selected programming language (${lang}).
3. Working, syntactically valid, complete code for the requested scope (no undefined classes/methods, no missing imports, no TODO/pass stubs).
4. Truthful engineering claims: never claim thread safety without real locking/atomic primitives, never claim transactional rollback without rollback logic, never claim idempotency without request-key deduplication.
5. Proper edge-case and exception handling.
6. Real-time interview candidate voice: first person, full words, no mock-interview dialogue, no "Strong Hire/No Hire" labels, no meta review commentary.

If the draft is already sound and has no real defects, return it unchanged. Otherwise return ONLY the corrected, ready-to-speak/use candidate answer.`,
    },
    {
      role: "user",
      content: `${contextBlock ? `${contextBlock}\n\n` : ""}INTERVIEWER QUESTION:
${input.question}

AUTOMATED CHECKS TO VERIFY/FIX:
${issueLines}

DRAFT CANDIDATE ANSWER TO VALIDATE AND FIX IF NEEDED:
${input.draftAnswer}`,
    },
  ];
}
