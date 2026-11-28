/**
 * Universal LLD Interview Engine — Comprehensive Automated Verification Suite.
 *
 * Covers 10+ representative LLD problems + unseen domains, all 20 LLD question
 * categories, multi-turn thread continuity, structured design-context extraction,
 * dynamic Settings code language selection, deterministic & independent code
 * validation (language, syntax, stubs, thread-safety/transaction/idempotency
 * claim truthfulness, scope drift, mock-interview rejection), and step-based
 * cost-optimized model routing.
 *
 * Run: npx tsx src/lib/lld-universal.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import {
  buildLldCategoryFocusBlock,
  buildLldLanguageGuidance,
  buildLldValidationReviewMessages,
  classifyLldQuestionCategory,
  extractLldDesignContext,
  formatLldDesignContextBlock,
  selectLldValidatorModel,
  shouldRunLldIndependentValidation,
  validateLldResponse,
  type LldQuestionCategory,
} from "./lld-engine";
import { classifyLldModelStage, resolveLldModelRoute } from "./dsa-model-route";
import { resolveLldInterviewTurn } from "./interview-round-strategy";
import { pickRoutedStreamModel } from "./model-router";
import { ROUTE_MODELS } from "./model-router.verify-fixtures";
import {
  detectSolveInterviewRound,
  getAnswerMaxTokens,
  isTrivialVoiceFollowUp,
  resolveEffectiveSolveInterviewRound,
} from "./solve-routing";
import { buildAnswerLengthUserBlock, classifyAnswerLength } from "./answer-length";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`ASSERTION FAILED: ${message}`);
}

const { lunaModel, haikuModel, terraModel, kimiModel, sonnetModel, lldEscalationModel, solModel } =
  ROUTE_MODELS;

// ════════════════════════════════════════════════════════════════════════════
// 1. Universal LLD Problem Detection (10 Representative + Additional + Unseen)
// ════════════════════════════════════════════════════════════════════════════

const REPRESENTATIVE_LLD_PROBLEMS: Array<[string, string]> = [
  ["Parking Lot", "Design a Parking Lot with multiple floors, vehicle compatibility, and concurrent entry gates."],
  ["Elevator System", "Design an Elevator System with state transitions, scheduling, and multiple elevators."],
  ["Splitwise", "Design Splitwise for expense splitting, balances, and debt settlement."],
  ["Library Management", "Design a Library Management System supporting books, copies, borrowing, and returns."],
  ["ATM", "Design an ATM with state management, transactions, and cash availability checks."],
  ["Notification System (LLD)", "Design a Notification System using channel abstraction, delivery strategies, and retries — LLD."],
  ["Rate Limiter (LLD)", "Design an in-memory Rate Limiter with time windows, thread-safe limits, and classes."],
  ["BookMyShow", "Design BookMyShow with seat selection, temporary locking, and booking confirmation."],
  ["Vending Machine", "Design a Vending Machine with state transitions, inventory, and payment handling."],
  ["Chess Game", "Design a Chess Game covering object modelling, move validation, and game state."],
  // Additional requested domains
  ["Food Ordering System", "Design a Food Ordering System with menus, carts, orders, and delivery assignment."],
  ["Logging Framework", "Design a Logging Framework with log levels, appenders, formatters, and thread safety."],
  ["File System", "Design an in-memory File System supporting directories, files, and path lookup."],
  ["Tic Tac Toe", "Design a Tic Tac Toe game with extensible board size and win detection."],
  ["Hotel Booking", "Design a Hotel Booking System with room types, availability, and reservations."],
  ["Inventory Management", "Design an Inventory Management System with warehouses, stock reservation, and restock."],
  ["Ride Sharing (LLD)", "Design the classes and interfaces for a Ride Sharing matching engine in memory."],
  ["Payment System (LLD)", "Design a Payment System low-level object model with pluggable payment methods and idempotency."],
  ["Cache Design (LLD)", "Design an in-memory LRU Cache with thread-safe get/put and pluggable eviction policy."],
  // Completely unseen domains (verifies zero problem-specific hardcoding)
  ["Unseen: Smart Thermostat", "Design a Smart Home Thermostat Controller with classes, interfaces, and state transitions."],
  ["Unseen: Course Registration", "Design a University Course Registration engine in memory with entities, waitlists, and thread-safe enrollment."],
  ["Unseen: Toll Booth", "Implement a highway toll booth system using object-oriented design and strategy patterns."],
];

for (const [name, prompt] of REPRESENTATIVE_LLD_PROBLEMS) {
  const detected = detectSolveInterviewRound(prompt);
  assert(detected === "lld", `${name}: expected round 'lld', got '${detected}'`);

  const userText = assembleSolveUserText({
    mode: "auto",
    source: "text",
    questionText: prompt,
    codeLanguage: "Java",
  });
  assert(/STAGE 1 ONLY/i.test(userText), `${name}: first turn starts with Stage 1 requirements/clarification`);
  assert(/Java/i.test(userText), `${name}: Settings codeLanguage Java is propagated`);

  const route = pickRoutedStreamModel({ source: "text", questionText: prompt }, ROUTE_MODELS);
  assert(
    route.interviewRound === "lld" && route.model === lunaModel && route.backupModel === haikuModel,
    `${name}: initial clarification uses cheap Luna + Haiku (got ${route.model}/${route.backupModel})`,
  );
}

// Verify HLD scale-first prompts are NOT hijacked by LLD
const HLD_MUST_STAY_HLD = [
  "Design a URL shortener for millions of users globally.",
  "Design a distributed rate limiter at scale for 10 million QPS.",
  "Suppose your team needs to deliver real-time push notifications to about ten million mobile users when events happen. How would you approach the system design?",
  "Design Uber at global scale with microservices and sharding.",
];
for (const hldPrompt of HLD_MUST_STAY_HLD) {
  assert(
    detectSolveInterviewRound(hldPrompt) === "system_design",
    `HLD preserved: ${hldPrompt}`,
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 2. Dynamic 20-Category Classification across Diverse LLD Domains
// ════════════════════════════════════════════════════════════════════════════

const ELEVATOR_CTX = `Q: Design an Elevator System with multiple elevators.
A: I would clarify how many floors and elevators we have and what scheduling policy to use. I will assume a single building with 10 floors and 3 elevators in memory.

Q: Yes, 10 floors and 3 elevators, nearest-car scheduling.
A: Got it — 10 floors, 3 elevators, nearest-car scheduling. Core classes: ElevatorSystem, ElevatorCar, Request, DispatchStrategy, ElevatorState enum.`;

const ELEVATOR_CTX_WITH_CODE = `${ELEVATOR_CTX}

Q: Write the core implementation in Java.
A: Here is the core Java implementation.
\`\`\`java
public class ElevatorController {
    private final List<ElevatorCar> cars;
    private final DispatchStrategy strategy;
    public ElevatorCar dispatch(Request request) {
        return strategy.selectCar(cars, request);
    }
}
\`\`\``;

const CATEGORY_CASES: Array<[string, string, LldQuestionCategory]> = [
  ["Yes, only cars and bikes, 3 floors.", `Q: Design a Parking Lot.\nA: Should we support multiple vehicle types and floors?`, "requirement_clarification"],
  ["What are the core functional requirements and actors?", ELEVATOR_CTX, "functional_requirements"],
  ["What non-functional requirements matter for this design?", ELEVATOR_CTX, "non_functional_requirements"],
  ["How would you model the domain states and lifecycle?", ELEVATOR_CTX, "domain_modelling"],
  ["What classes and enums would you create?", ELEVATOR_CTX, "entity_class_identification"],
  ["What are the responsibilities and methods of ElevatorController?", ELEVATOR_CTX, "class_responsibilities"],
  ["How do these classes relate — composition or aggregation?", ELEVATOR_CTX, "class_relationships"],
  ["What interfaces and abstractions should we introduce for decoupling?", ELEVATOR_CTX, "interface_abstraction_design"],
  ["How does your design apply SOLID principles like Open-Closed and DIP?", ELEVATOR_CTX, "solid_principles"],
  ["Which design pattern would you use for pluggable scheduling strategies?", ELEVATOR_CTX, "design_patterns"],
  ["Walk me through the end-to-end flow when a user presses the floor button.", ELEVATOR_CTX, "business_logic_workflows"],
  ["Can you write the working code for the dispatcher and elevator car?", ELEVATOR_CTX, "code_implementation"],
  ["How would you handle concurrent requests from multiple floors safely?", ELEVATOR_CTX, "concurrency_thread_safety"],
  ["What if an elevator fails halfway or a request has an invalid floor — how do you handle exceptions and rollback?", ELEVATOR_CTX, "exception_failure_handling"],
  ["What edge cases should we consider when all elevators are full or at capacity?", ELEVATOR_CTX, "edge_cases"],
  ["How extensible is this if we add VIP priority elevators later?", ELEVATOR_CTX, "extensibility_scalability"],
  ["Why did you choose composition over inheritance here? What are the trade-offs?", ELEVATOR_CTX, "design_tradeoffs"],
  ["Can you implement it?", ELEVATOR_CTX_WITH_CODE, "code_modification_followup"],
  ["Modify the dispatch method to make it thread-safe.", ELEVATOR_CTX_WITH_CODE, "code_modification_followup"],
  ["Can you review this code for thread-safety bugs and design flaws?", ELEVATOR_CTX_WITH_CODE, "code_review_validation"],
];

for (const [question, ctx, expectedCategory] of CATEGORY_CASES) {
  const effectiveRound = resolveEffectiveSolveInterviewRound(question, ctx);
  assert(
    effectiveRound === "lld",
    `LLD thread preserved for "${question}" (got ${effectiveRound})`,
  );
  const turn = resolveLldInterviewTurn(question, ctx);
  assert(turn !== "first_clarify", `Follow-up "${question}" must NOT restart Stage 1`);
  const classified = classifyLldQuestionCategory({
    question,
    conversationContext: ctx,
    turn,
  });
  assert(
    classified.category === expectedCategory,
    `Category for "${question}": expected ${expectedCategory}, got ${classified.category}`,
  );
}

// Unrelated topic switch still leaves the LLD thread cleanly
assert(
  resolveEffectiveSolveInterviewRound("What is TCP?", ELEVATOR_CTX) === "technical_screening",
  "Unrelated technical concept switches away from LLD thread",
);
assert(
  resolveEffectiveSolveInterviewRound(
    "Given an array of integers and a target, return the indices of two numbers that add up to the target.",
    ELEVATOR_CTX,
  ) === "coding_dsa",
  "Fresh standalone DSA problem switches away from LLD thread",
);
assert(
  resolveEffectiveSolveInterviewRound("Tell me about yourself", ELEVATOR_CTX) === "hr_screening",
  "Fresh HR question switches away from LLD thread",
);

// Voice short follow-ups on an LLD thread are NOT hijacked by trivial_follow_up
for (const shortVoiceLine of [
  "Yes, cars and bikes.",
  "Can you implement it?",
  "What about concurrency?",
  "Add VIP seats.",
]) {
  assert(
    !isTrivialVoiceFollowUp({
      source: "voice",
      questionText: shortVoiceLine,
      conversationContext: ELEVATOR_CTX,
    }),
    `Voice LLD follow-up "${shortVoiceLine}" must not downgrade to trivial_follow_up`,
  );
  const voiceRoute = pickRoutedStreamModel(
    {
      source: "voice",
      questionText: shortVoiceLine,
      conversationContext: ELEVATOR_CTX,
    },
    ROUTE_MODELS,
  );
  assert(
    voiceRoute.interviewRound === "lld",
    `Voice LLD follow-up "${shortVoiceLine}" stays on lld round (got ${voiceRoute.interviewRound})`,
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 3. Multi-Turn Context Preservation & Consistency Anchor (Even Past 4500 Chars!)
// ════════════════════════════════════════════════════════════════════════════

const BIG_CODE_BODY = Array.from(
  { length: 95 },
  (_, i) => `    private void helperStep${i}(ParkingSpot spot) { if (spot == null) throw new IllegalArgumentException(); }`,
).join("\n");

const LONG_PARKING_THREAD = `Q: Design a Parking Lot.
A: Should we support different vehicle types and multiple floors? I will assume single building in memory.

Q: Yes, only cars and bikes. No trucks. 3 floors, nearest-spot strategy.
A: Confirmed: only cars and bikes (no trucks), 3 floors, nearest-spot allocation strategy.

Q: How would you design the classes?
A: Core classes: ParkingLot, ParkingFloor, ParkingSpot, Vehicle, Ticket, VehicleType enum, and interface SpotAllocationStrategy with NearestSpotStrategy.

Q: Can you implement the core allocation logic in Java?
A: Here is the Java implementation using SpotAllocationStrategy and NearestSpotStrategy.
\`\`\`java
public interface SpotAllocationStrategy {
    ParkingSpot findSpot(List<ParkingFloor> floors, Vehicle vehicle);
}
public class ParkingLot {
    private final List<ParkingFloor> floors;
    private final SpotAllocationStrategy allocationStrategy;
    public Ticket parkVehicle(Vehicle vehicle) {
        ParkingSpot spot = allocationStrategy.findSpot(floors, vehicle);
        return new Ticket(vehicle, spot);
    }
${BIG_CODE_BODY}
}
\`\`\`

Q: How would you prevent two vehicles from getting the same parking spot?
A: I would synchronize allocation per spot using a ReentrantLock on ParkingSpot or atomic compare-and-set on spot occupancy inside parkVehicle.`;

assert(LONG_PARKING_THREAD.length > 6000, "Test fixture exceeds old 4500-char compaction limit");

const extractedCtx = extractLldDesignContext({
  question: "Can you implement it?",
  conversationContext: LONG_PARKING_THREAD,
  codeLanguage: "Java",
});

assert(extractedCtx.originalProblem.includes("Parking Lot"), "Preserves original problem statement");
assert(
  extractedCtx.confirmedRequirements.some((r) => /only cars and bikes/i.test(r)),
  "Preserves early confirmed requirements ('only cars and bikes') even after long code turn",
);
assert(
  extractedCtx.domainEntities.includes("ParkingLot") &&
    extractedCtx.domainEntities.includes("ParkingSpot") &&
    extractedCtx.domainEntities.includes("Ticket"),
  "Extracts established domain entities",
);
assert(
  extractedCtx.interfacesAbstractions.includes("SpotAllocationStrategy"),
  "Extracts established interfaces/abstractions",
);
assert(extractedCtx.hasCode, "Detects existing code in thread");
assert(extractedCtx.latestCodeLanguage === "java", "Tracks existing code language");

const formattedCtxBlock = formatLldDesignContextBlock(extractedCtx);
assert(formattedCtxBlock.includes("LLD DESIGN CONTEXT"), "Formats design context header");
assert(formattedCtxBlock.includes("only cars and bikes"), "Confirmed requirements appear in prompt anchor");
assert(formattedCtxBlock.includes("SpotAllocationStrategy"), "Established interface appears in prompt anchor");

const assembledModifyTurn = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "Can you implement it?",
  conversationContext: LONG_PARKING_THREAD,
  codeLanguage: "Java",
});
assert(
  assembledModifyTurn.includes("LLD DESIGN CONTEXT") &&
    assembledModifyTurn.includes("only cars and bikes") &&
    assembledModifyTurn.includes("Incremental Code Modification Follow-Up") &&
    assembledModifyTurn.includes("SETTINGS → CODE LANGUAGE") &&
    assembledModifyTurn.includes("Java"),
  "Assembled 'Can you implement it?' turn carries full design context, incremental modification guidance, and Java setting",
);
assert(
  !/STAGE 1 ONLY/i.test(assembledModifyTurn),
  "Modification follow-up never restarts Stage 1",
);
assert(
  getAnswerMaxTokens(
    {
      source: "text",
      questionText: "Modify parkVehicle to be thread-safe.",
      conversationContext: LONG_PARKING_THREAD,
    },
    "Modify parkVehicle to be thread-safe.",
  ) >= 4096,
  "Code modification follow-up gets >= 4096 output tokens",
);

// Verify fixed answer-length rule for lld-code+follow-up
const lldCodeLengthBlock = buildAnswerLengthUserBlock({
  round: "lld",
  question: "Write the code for spot allocation.",
  conversationContext: LONG_PARKING_THREAD,
});
assert(
  classifyAnswerLength({
    round: "lld",
    question: "Write the code for spot allocation.",
    conversationContext: LONG_PARKING_THREAD,
  }).category.startsWith("lld-code"),
  "LLD code follow-up classified as lld-code*",
);
assert(
  /fenced working code in the Settings language/i.test(lldCodeLengthBlock),
  "lld-code+follow-up injects code-excluded-from-spoken-ceiling rule (was previously dead code)",
);

// ════════════════════════════════════════════════════════════════════════════
// 4. Dynamic Programming Language Selection (Zero Python Hardcoding!)
// ════════════════════════════════════════════════════════════════════════════

const LANGUAGES_TO_TEST: Array<[string, string]> = [
  ["Java", "java"],
  ["TypeScript", "typescript"],
  ["C++", "cpp"],
  ["C#", "csharp"],
  ["Golang (Go)", "go"],
  ["Rust", "rust"],
  ["Kotlin", "kotlin"],
  ["Python", "python"],
];

for (const [lang, expectedFence] of LANGUAGES_TO_TEST) {
  const userText = assembleSolveUserText({
    mode: "auto",
    source: "text",
    questionText: "Implement the BookMyShow SeatLockManager class.",
    conversationContext: `Q: Design BookMyShow with seat locking.\nA: Core classes: Show, Seat, SeatLockManager, BookingService.`,
    codeLanguage: lang,
  });
  assert(
    userText.includes(lang) && userText.includes(`\`${expectedFence}\``),
    `Language ${lang} (fence ${expectedFence}) injected dynamically into LLD prompt`,
  );
  if (lang !== "Python") {
    assert(
      !userText.includes("SETTINGS → CODE LANGUAGE (mandatory for runnable **Code:** / fenced solution this turn): Python"),
      `Settings language ${lang} never falls back to Python`,
    );
  }
  const guidance = buildLldLanguageGuidance(lang);
  assert(guidance.includes(lang), `Language idiom guidance generated for ${lang}`);
}

// ════════════════════════════════════════════════════════════════════════════
// 5. Code Validation & Claim Truthfulness (Thread Safety, Idempotency, Tx, Scope)
// ════════════════════════════════════════════════════════════════════════════

const codeImplClass = classifyLldQuestionCategory({
  question: "Implement thread-safe seat booking in Java.",
  conversationContext: `Q: Design BookMyShow.\nA: Classes: Show, Seat, BookingService.`,
  turn: "follow_up",
});

// 5A. Catches unsupported thread-safety claim (claims thread-safe, NO lock/atomic in code!)
const fakeThreadSafe = validateLldResponse({
  answerText: `This implementation is thread-safe and prevents double-booking when two users select the same seat concurrently.
\`\`\`java
public class BookingService {
    private final Map<String, Boolean> seats = new HashMap<>();
    public boolean book(String seatId) {
        if (Boolean.TRUE.equals(seats.get(seatId))) return false;
        seats.put(seatId, true);
        return true;
    }
}
\`\`\``,
  codeLanguage: "Java",
  classification: codeImplClass,
});
assert(
  !fakeThreadSafe.ok && fakeThreadSafe.issues.some((i) => i.code === "UNSUPPORTED_CONCURRENCY_CLAIM"),
  "Validator catches fake thread-safety claim when code has no lock/atomic primitive",
);
assert(
  shouldRunLldIndependentValidation({
    classification: codeImplClass,
    validationReport: fakeThreadSafe,
    answerText: "```java\nclass X {}\n```",
  }),
  "Critical concurrency claim defect triggers independent validation/repair",
);

// 5B. Accepts genuine thread-safe implementation (ReentrantLock + proper Java)
const realThreadSafe = validateLldResponse({
  answerText: `This implementation is thread-safe using a per-seat ReentrantLock to prevent double-booking.
\`\`\`java
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;

public class BookingService {
    private final ConcurrentHashMap<String, ReentrantLock> locks = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Boolean> booked = new ConcurrentHashMap<>();

    public boolean book(String seatId) {
        ReentrantLock lock = locks.computeIfAbsent(seatId, k -> new ReentrantLock());
        lock.lock();
        try {
            if (Boolean.TRUE.equals(booked.get(seatId))) return false;
            booked.put(seatId, true);
            return true;
        } finally {
            lock.unlock();
        }
    }
}
\`\`\``,
  codeLanguage: "Java",
  classification: codeImplClass,
});
assert(realThreadSafe.ok, `Valid thread-safe Java passes validation (issues: ${JSON.stringify(realThreadSafe.issues)})`);

// 5C. Catches unsupported idempotency claim
const fakeIdempotent = validateLldResponse({
  answerText: `The payment service is idempotent and safely handles duplicate requests.
\`\`\`typescript
export class PaymentService {
  charge(amount: number): string {
    return "charged-" + amount;
  }
}
\`\`\``,
  codeLanguage: "TypeScript",
  classification: codeImplClass,
});
assert(
  !fakeIdempotent.ok && fakeIdempotent.issues.some((i) => i.code === "UNSUPPORTED_IDEMPOTENCY_CLAIM"),
  "Validator catches unsupported idempotency claim",
);

// 5D. Accepts genuine idempotency implementation
const realIdempotent = validateLldResponse({
  answerText: `The payment service is idempotent by tracking each idempotencyKey.
\`\`\`typescript
export class PaymentService {
  private processedKeys = new Map<string, string>();
  charge(idempotencyKey: string, amount: number): string {
    const existing = this.processedKeys.get(idempotencyKey);
    if (existing) return existing;
    const receipt = "charged-" + amount;
    this.processedKeys.set(idempotencyKey, receipt);
    return receipt;
  }
}
\`\`\``,
  codeLanguage: "TypeScript",
  classification: codeImplClass,
});
assert(realIdempotent.ok, "Genuine idempotency implementation passes validation");

// 5E. Catches wrong programming language (Python emitted when Settings is Java)
const wrongLang = validateLldResponse({
  answerText: `Here is the implementation.
\`\`\`python
class VendingMachine:
    def select_item(self, code):
        return code
\`\`\``,
  codeLanguage: "Java",
  classification: codeImplClass,
});
assert(
  !wrongLang.ok && wrongLang.issues.some((i) => i.code === "WRONG_LANGUAGE"),
  "Validator catches Python code emitted when Settings language is Java",
);

// 5F. Catches scope drift (confirmed "only cars and bikes", code introduces TRUCK)
const scopeDrift = validateLldResponse({
  answerText: `Here is the enum for vehicles.
\`\`\`java
public enum VehicleType {
    CAR, BIKE, TRUCK
}
\`\`\``,
  codeLanguage: "Java",
  classification: codeImplClass,
  designContext: extractedCtx,
});
assert(
  !scopeDrift.ok && scopeDrift.issues.some((i) => i.code === "SCOPE_CONSISTENCY_VIOLATION"),
  "Validator catches silent scope drift (TRUCK introduced despite 'only cars and bikes')",
);

// 5G. Catches unimplemented stubs & unbalanced braces & mock-interview artifacts
const stubCode = validateLldResponse({
  answerText: `Here is the allocator.
\`\`\`java
public class Allocator {
    public void allocate() {
        // TODO: implement allocation logic
    }
}
\`\`\``,
  codeLanguage: "Java",
  classification: codeImplClass,
});
assert(
  !stubCode.ok && stubCode.issues.some((i) => i.code === "UNIMPLEMENTED_STUB"),
  "Validator catches TODO/placeholder stubs",
);

const mockArtifact = validateLldResponse({
  answerText: `Interviewer: How would you design an ATM?\nCandidate: I would use State pattern.\nEvaluation: Strong Hire.`,
  codeLanguage: "Java",
  classification: codeImplClass,
});
assert(
  !mockArtifact.ok && mockArtifact.issues.some((i) => i.code === "MOCK_INTERVIEW_ARTIFACT"),
  "Validator rejects mock-interview dialogue & Strong Hire labels",
);

// 5H. Small conceptual follow-ups NEVER trigger expensive independent validation
const conceptualClass = classifyLldQuestionCategory({
  question: "Why did you choose Strategy pattern for split calculations?",
  conversationContext: `Q: Design Splitwise.\nA: Classes: Expense, Split, SplitStrategy.`,
  turn: "follow_up",
});
const conceptualText =
  "I chose Strategy so equal, exact, and percentage split rules stay isolated in separate classes behind SplitStrategy. Adding a new split rule requires a new implementation without changing ExpenseService.";
const conceptualReport = validateLldResponse({
  answerText: conceptualText,
  codeLanguage: "Java",
  classification: conceptualClass,
});
assert(
  conceptualReport.ok &&
    !shouldRunLldIndependentValidation({
      classification: conceptualClass,
      validationReport: conceptualReport,
      answerText: conceptualText,
    }),
  "Small conceptual follow-up skips independent validation (cost & latency optimized)",
);

// 5I. Independent validator model is always DIFFERENT from generator and reuses configured aliases
const valFromTerra = selectLldValidatorModel(terraModel, ROUTE_MODELS);
assert(
  valFromTerra.primary === (kimiModel as string) && valFromTerra.primary !== (terraModel as string),
  "OpenAI Terra draft validated independently by Moonshot Kimi",
);
const valFromSonnet = selectLldValidatorModel(sonnetModel, ROUTE_MODELS);
assert(
  valFromSonnet.primary === (terraModel as string) && valFromSonnet.primary !== (sonnetModel as string),
  "Anthropic Sonnet draft validated independently by OpenAI Terra",
);
const valFromKimi = selectLldValidatorModel(kimiModel, ROUTE_MODELS);
assert(
  valFromKimi.primary === (terraModel as string) && valFromKimi.primary !== (kimiModel as string),
  "Moonshot Kimi draft validated independently by OpenAI Terra",
);

const reviewMsgs = buildLldValidationReviewMessages({
  question: "Implement thread-safe booking.",
  draftAnswer: "draft",
  codeLanguage: "Java",
  designContext: extractedCtx,
  validationReport: fakeThreadSafe,
});
assert(
  reviewMsgs.length === 2 &&
    reviewMsgs[0]!.content.includes("Java") &&
    reviewMsgs[1]!.content.includes("UNSUPPORTED_CONCURRENCY_CLAIM"),
  "Validation review prompt carries Settings language, design context, and flagged defects",
);

// ════════════════════════════════════════════════════════════════════════════
// 6. Step-Based Model Routing & Cost Optimization Across Universal LLD Tasks
// ════════════════════════════════════════════════════════════════════════════

const SPLITWISE_CTX = `Q: Design Splitwise for expense splitting and debt settlement.
A: Should we support equal, exact, and percentage splits plus debt simplification?`;

const ROUTING_CASES: Array<[string, string, string, string, string]> = [
  ["Requirement clarification", "Yes, equal, exact, and percentage splits.", SPLITWISE_CTX, lunaModel, haikuModel],
  ["Entity identification", "What classes and enums would you create?", SPLITWISE_CTX, lunaModel, haikuModel],
  ["Class relationships", "How do Expense, Split, and User relate?", SPLITWISE_CTX, terraModel, kimiModel],
  ["Interfaces & abstractions", "What interface would you define for split validation?", SPLITWISE_CTX, terraModel, kimiModel],
  ["Design patterns", "Which design pattern fits different split types?", SPLITWISE_CTX, terraModel, kimiModel],
  ["SOLID principles", "How does this satisfy Open-Closed and Dependency Inversion?", SPLITWISE_CTX, terraModel, kimiModel],
  ["Exception / failure handling", "What if settlement fails halfway and needs rollback?", SPLITWISE_CTX, terraModel, kimiModel],
  ["Core code implementation", "Write the core Java code for ExpenseService.", SPLITWISE_CTX, terraModel, kimiModel],
  ["Standard concurrency", "How would you make balance updates thread-safe?", SPLITWISE_CTX, terraModel, kimiModel],
  [
    "Hard multi-signal concurrency + state machine",
    "Implement ATM transaction state machine with deadlock-free locking and optimistic vs pessimistic concurrency.",
    `Q: Design an ATM.\nA: States: Idle, HasCard, Authenticated, Dispensing.`,
    sonnetModel,
    lldEscalationModel,
  ],
];

for (const [label, q, ctx, expPrimary, expBackup] of ROUTING_CASES) {
  const route = resolveLldModelRoute({ conversationContext: ctx, companyType: "product" }, q, ROUTE_MODELS);
  assert(
    route.primary === expPrimary && route.backup === expBackup,
    `LLD routing [${label}]: expected ${expPrimary}/${expBackup}, got ${route.primary}/${route.backup}`,
  );
}

// Verify category focus block never includes mock-interview evaluation labels
const focusBlock = buildLldCategoryFocusBlock({
  classification: conceptualClass,
  designContext: extractedCtx,
  codeLanguage: "Java",
});
assert(
  focusBlock.includes("CATEGORY FOCUS") && !/Strong Hire|No Hire/i.test(focusBlock),
  "Category focus block is focused and free of mock-interview scoring",
);
assert(
  classifyLldModelStage("What if a partial payment fails and needs rollback?", SPLITWISE_CTX, "follow_up") ===
    "concurrency",
  "Failure/rollback reasoning routes to strong concurrency/failure stage",
);

// ════════════════════════════════════════════════════════════════════════════
// 7. End-to-End Multi-Turn Progression Across ALL 10 Representative LLD Problems
// ════════════════════════════════════════════════════════════════════════════

type MultiTurnScenario = {
  name: string;
  language: string;
  initialPrompt: string;
  clarificationReply: string;
  designFollowUp: string;
  challengeFollowUp: string;
  codeFollowUp: string;
  expectedEntity: string;
};

const TEN_LLD_SCENARIOS: MultiTurnScenario[] = [
  {
    name: "Parking Lot",
    language: "Java",
    initialPrompt: "Design a Parking Lot.",
    clarificationReply: "Yes, cars and bikes only, 3 floors.",
    designFollowUp: "How would you design the classes and allocation strategy?",
    challengeFollowUp: "How would you prevent two vehicles from getting the same parking spot?",
    codeFollowUp: "Can you implement the thread-safe allocation method?",
    expectedEntity: "ParkingLot",
  },
  {
    name: "Elevator System",
    language: "C++",
    initialPrompt: "Design an Elevator System for a building with multiple lifts.",
    clarificationReply: "12 floors, 4 elevators, nearest-car scheduling.",
    designFollowUp: "How do the classes and state transitions fit together?",
    challengeFollowUp: "What if an elevator breaks down mid-trip while serving requests?",
    codeFollowUp: "Write the core C++ code for the ElevatorController dispatch logic.",
    expectedEntity: "ElevatorController",
  },
  {
    name: "Splitwise",
    language: "TypeScript",
    initialPrompt: "Design Splitwise.",
    clarificationReply: "Support equal, exact, and percentage splits plus simplify debts.",
    designFollowUp: "Which design pattern fits the split calculation rules?",
    challengeFollowUp: "What edge cases happen with floating-point rounding or zero-amount splits?",
    codeFollowUp: "Implement the ExpenseService and SplitStrategy in TypeScript.",
    expectedEntity: "ExpenseService",
  },
  {
    name: "Library Management",
    language: "C#",
    initialPrompt: "Design a Library Management System.",
    clarificationReply: "Multiple copies per book, max 5 active loans per member, late fines.",
    designFollowUp: "What are the relationships between Book, BookCopy, Member, and Loan?",
    challengeFollowUp: "What if two members try to borrow the last available copy simultaneously?",
    codeFollowUp: "Implement borrowCopy and returnCopy in C#.",
    expectedEntity: "LibraryService",
  },
  {
    name: "ATM",
    language: "Java",
    initialPrompt: "Design an ATM.",
    clarificationReply: "Card authentication, balance check, cash withdrawal, and PIN retry limit.",
    designFollowUp: "How would you model the ATM states and transitions?",
    challengeFollowUp: "What if the ATM runs out of cash or fails halfway during dispensing?",
    codeFollowUp: "Write the Java implementation for the ATM state machine.",
    expectedEntity: "AtmState",
  },
  {
    name: "Notification System (LLD)",
    language: "Golang (Go)",
    initialPrompt: "Design a Notification System using channel abstraction and retries — LLD.",
    clarificationReply: "Support Email, SMS, and Push channels with exponential backoff retries.",
    designFollowUp: "How does your interface design satisfy Open-Closed and Dependency Inversion?",
    challengeFollowUp: "How do you guarantee idempotent delivery on retries?",
    codeFollowUp: "Write the Go implementation for NotificationDispatcher and channels.",
    expectedEntity: "NotificationDispatcher",
  },
  {
    name: "Rate Limiter (LLD)",
    language: "Rust",
    initialPrompt: "Design an in-memory Rate Limiter with time windows and classes.",
    clarificationReply: "Support token bucket and sliding window counter per user key.",
    designFollowUp: "What interfaces and classes would you design for pluggable algorithms?",
    challengeFollowUp: "How do you make allowRequest thread-safe under high concurrency?",
    codeFollowUp: "Implement the thread-safe TokenBucketLimiter in Rust.",
    expectedEntity: "RateLimiter",
  },
  {
    name: "BookMyShow",
    language: "Kotlin",
    initialPrompt: "Design BookMyShow with seat selection and temporary locking.",
    clarificationReply: "Temporary seat hold expires after 5 minutes if payment is not completed.",
    designFollowUp: "Walk me through the end-to-end seat hold and booking confirmation flow.",
    challengeFollowUp: "How do you prevent double booking when two users click the same seat?",
    codeFollowUp: "Implement SeatLockManager and BookingService in Kotlin.",
    expectedEntity: "SeatLockManager",
  },
  {
    name: "Vending Machine",
    language: "Python",
    initialPrompt: "Design a Vending Machine.",
    clarificationReply: "Coins and notes, exact change check, item inventory, and cancel/refund.",
    designFollowUp: "Which design pattern models Idle, HasMoney, and Dispensing states cleanly?",
    challengeFollowUp: "What if the machine cannot dispense exact change after payment?",
    codeFollowUp: "Write the Python implementation for VendingMachine and its states.",
    expectedEntity: "VendingMachine",
  },
  {
    name: "Chess Game",
    language: "Java",
    initialPrompt: "Design a Chess Game.",
    clarificationReply: "Standard 8x8 board, two human players, check/checkmate, and move history.",
    designFollowUp: "How would you structure Board, Piece subclasses, and Move validation?",
    challengeFollowUp: "What edge cases like pinned pieces, castling, or stalemate must validation handle?",
    codeFollowUp: "Implement Piece move validation and Board.makeMove in Java.",
    expectedEntity: "Board",
  },
];

for (const s of TEN_LLD_SCENARIOS) {
  // Turn 1: initial problem -> Stage 1 only, cheap Luna
  assert(detectSolveInterviewRound(s.initialPrompt) === "lld", `${s.name}: T1 detected as lld`);
  assert(resolveLldInterviewTurn(s.initialPrompt, "") === "first_clarify", `${s.name}: T1 first_clarify`);

  // Turn 2: clarification reply -> stays LLD, never restarts Stage 1
  const ctx2 = `Q: ${s.initialPrompt}\nA: Could you confirm the core rules and constraints? I will assume in-memory scope.`;
  assert(
    resolveEffectiveSolveInterviewRound(s.clarificationReply, ctx2) === "lld",
    `${s.name}: T2 clarification stays lld`,
  );
  assert(
    resolveLldInterviewTurn(s.clarificationReply, ctx2) !== "first_clarify",
    `${s.name}: T2 does not restart Stage 1`,
  );

  // Turn 3: class / pattern / relationship / SOLID / workflow follow-up -> stays LLD, preserves confirmed reqs
  const ctx3 = `${ctx2}\n\nQ: ${s.clarificationReply}\nA: Confirmed. Core class ${s.expectedEntity} coordinates the domain workflow.`;
  assert(
    resolveEffectiveSolveInterviewRound(s.designFollowUp, ctx3) === "lld",
    `${s.name}: T3 design follow-up stays lld`,
  );
  const t3User = assembleSolveUserText({
    mode: "auto",
    source: "text",
    questionText: s.designFollowUp,
    conversationContext: ctx3,
    codeLanguage: s.language,
  });
  assert(
    t3User.includes("LLD DESIGN CONTEXT") &&
      t3User.includes(s.expectedEntity) &&
      !/STAGE 1 ONLY/i.test(t3User),
    `${s.name}: T3 carries design context (${s.expectedEntity}) without restarting`,
  );

  // Turn 4: concurrency / failure / edge-case challenge -> stays LLD, routes to Terra/Kimi (or escalated)
  const ctx4 = `${ctx3}\n\nQ: ${s.designFollowUp}\nA: ${s.expectedEntity} delegates policy logic cleanly via interfaces.`;
  assert(
    resolveEffectiveSolveInterviewRound(s.challengeFollowUp, ctx4) === "lld",
    `${s.name}: T4 challenge stays lld`,
  );
  const t4Route = pickRoutedStreamModel(
    { source: "text", questionText: s.challengeFollowUp, conversationContext: ctx4 },
    ROUTE_MODELS,
  );
  assert(
    t4Route.interviewRound === "lld" && t4Route.model !== lunaModel,
    `${s.name}: T4 challenge escalates off cheap Luna to stronger reasoning model (got ${t4Route.model})`,
  );

  // Turn 5: code implementation -> stays LLD, Settings language enforced, >= 4096 token budget
  const ctx5 = `${ctx4}\n\nQ: ${s.challengeFollowUp}\nA: We guard critical sections and handle failures explicitly inside ${s.expectedEntity}.`;
  assert(
    resolveEffectiveSolveInterviewRound(s.codeFollowUp, ctx5) === "lld",
    `${s.name}: T5 code ask stays lld (never hijacked by DSA)`,
  );
  const t5User = assembleSolveUserText({
    mode: "auto",
    source: "text",
    questionText: s.codeFollowUp,
    conversationContext: ctx5,
    codeLanguage: s.language,
  });
  assert(
    t5User.includes(s.language) &&
      t5User.includes("SETTINGS → CODE LANGUAGE") &&
      t5User.includes(s.expectedEntity) &&
      t5User.includes("CODE QUALITY & INTERNAL TECHNICAL SELF-REVIEW"),
    `${s.name}: T5 enforces ${s.language}, preserves ${s.expectedEntity}, and injects code quality review`,
  );
  assert(
    getAnswerMaxTokens(
      { source: "text", questionText: s.codeFollowUp, conversationContext: ctx5 },
      s.codeFollowUp,
    ) >= 4096,
    `${s.name}: T5 code ask receives >= 4096 token budget`,
  );
}

console.log(
  `lld-universal.verify: ALL CHECKS PASSED (${REPRESENTATIVE_LLD_PROBLEMS.length} LLD domains, ${TEN_LLD_SCENARIOS.length} end-to-end multi-turn scenarios, ${CATEGORY_CASES.length} question categories, ${LANGUAGES_TO_TEST.length} languages, validation & routing verified)`,
);
