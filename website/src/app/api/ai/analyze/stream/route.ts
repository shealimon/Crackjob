import { assertCanSolve, getAccessSnapshot, noteSolveRecorded } from "@/lib/access";
import { analyzeStreamRequestSchema } from "@/lib/analyze-contract";
import { isAuthSkipped, requireUser } from "@/lib/api-auth";
import { applyFreeAnswerGate, type FreeAnswerTier } from "@/lib/explore-answer";
import { streamSolve, tokensToCredits, type StreamSolveEvent } from "@/lib/ai";
import { recordAiUsage } from "@/lib/credits";
import { json, ndjsonStream, optionsCors } from "@/lib/http";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { resolveStreamSolvePreflight } from "@/lib/analyze-stream-context";

const schema = analyzeStreamRequestSchema;

export function OPTIONS() {
  return optionsCors();
}

export async function POST(request: Request) {
  const authed = await requireUser(request);
  if ("error" in authed) {
    return json({ error: authed.error }, { status: authed.status });
  }

  const limited = checkRateLimit(`ai:analyze:${authed.userId}`, {
    limit: 90,
    windowMs: 60 * 1000,
  });
  if (!limited.ok) {
    return rateLimitResponse(limited.retryAfterSec);
  }

  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return json(
      { error: "Send mode plus a screenshot or pasted question" },
      { status: 400 },
    );
  }

  const tReq = Date.now();
  const questionText = body.data.questionText?.trim() || "";
  // Prefer ordered multi-shot list; keep single imageBase64 as the legacy path.
  const resolvedImages =
    body.data.imageBase64s && body.data.imageBase64s.length > 1
      ? body.data.imageBase64s
      : body.data.imageBase64
        ? [body.data.imageBase64]
        : [];
  const primaryImage = resolvedImages[0];
  const isScreenshotOnly = resolvedImages.length > 0 && !questionText;

  // Preflight (experience band / resume context) does not depend on the access
  // check — start it now so the two DB lookups overlap instead of queueing.
  const preflightPromise = resolveStreamSolvePreflight({
    userId: authed.userId,
    questionText,
    isScreenshotOnly,
    clientExtraContext: body.data.extraContext,
  });
  // If access is denied below, the result is never awaited — don't leave a dangling rejection.
  preflightPromise.catch(() => undefined);

  let access;
  if (!isAuthSkipped()) {
    try {
      access = await assertCanSolve(authed.userId);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Upgrade required";
      // One snapshot for the 402 payload — avoid a second pre-stream DB round-trip on success.
      const snap = await getAccessSnapshot(authed.userId).catch(() => null);
      return json(
        {
          error: message,
          creditBalance: snap?.exploreRemaining ?? 0,
          creditsLow: true,
          exploreLimit: true,
          upgradeRequired: true,
        },
        { status: 402 },
      );
    }
  } else {
    access = await getAccessSnapshot(authed.userId);
  }

  const tAccess = Date.now();

  const fullAccess = isAuthSkipped() || access.fullAccess;
  const answerTier: FreeAnswerTier = fullAccess ? "full" : (access.answerTier ?? "full");

  return ndjsonStream(async (send) => {
    const jobId = crypto.randomUUID();
    send({ type: "start", mode: body.data.mode });

    const { liveExperience, extraContext } = await preflightPromise;
    const tPreflight = Date.now();
    let loggedFirstDelta = false;

    const solveOptions = {
      mode: body.data.mode,
      imageBase64: primaryImage,
      imageBase64s: resolvedImages.length > 1 ? resolvedImages : undefined,
      mimeType: body.data.mimeType,
      questionText: body.data.questionText,
      extraContext,
      conversationContext:
        resolvedImages.length > 1 ? undefined : body.data.conversationContext,
      documentContext: body.data.documentContext,
      documentName: body.data.documentName,
      outputLanguage: body.data.outputLanguage,
      codeLanguage: body.data.codeLanguage,
      databaseLanguage: body.data.databaseLanguage,
      companyType: body.data.companyType,
      source: body.data.source,
      taskContext: body.data.taskContext,
      interactiveHandsOn: body.data.interactiveHandsOn,
      liveExperience,
      resumeUserId: authed.userId,
    };

    try {
      for await (const event of streamSolve(solveOptions)) {
        if (event.type === "delta") {
          if (!loggedFirstDelta && event.result.solution.trim()) {
            loggedFirstDelta = true;
            console.info(
              `[analyze] before-model=${tPreflight - tReq}ms (access=${tAccess - tReq}ms preflight-wait=${tPreflight - tAccess}ms) first-token-at=${Date.now() - tReq}ms`,
            );
          }
          const gated = applyFreeAnswerGate(event.result, answerTier, false);
          send({
            type: "delta",
            result: gated.result,
            partialAnswer: gated.partialAnswer,
            upgradePrompt: gated.upgradePrompt,
          });
          continue;
        }

        await handleSolveDone(event, {
          send,
          jobId,
          userId: authed.userId,
          mode: body.data.mode,
          fullAccess,
          answerTier,
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Analyze failed";
      send({
        type: "error",
        error: message,
        jobId,
        status: 500,
      });
    }
  });
}

async function handleSolveDone(
  event: Extract<StreamSolveEvent, { type: "done" }>,
  ctx: {
    send: (payload: Record<string, unknown>) => void;
    jobId: string;
    userId: string;
    mode: string;
    fullAccess: boolean;
    answerTier: FreeAnswerTier;
  },
) {
  const creditsUsed = tokensToCredits(event.inputTokens, event.outputTokens);
  const gated = applyFreeAnswerGate(event.result, ctx.answerTier, true);

  // Send `done` from the cached snapshot first — recording usage and the
  // fresh access snapshot happen in the background so DB latency does not
  // delay the completed answer reaching the overlay.
  const access = await getAccessSnapshot(ctx.userId);
  const accessLevel = ctx.fullAccess ? "full" : "explore";
  void recordAiUsage({
    id: ctx.jobId,
    userId: ctx.userId,
    model: event.model,
    inputTokens: event.inputTokens,
    outputTokens: event.outputTokens,
    cachedInputTokens: event.cachedInputTokens ?? 0,
    taskCategory: event.taskCategory,
    creditsUsed,
    accessLevel,
  })
    // Update the cached snapshot in place — dropping it made the next Ctrl+Enter
    // wait on a remote DB read before OpenAI was even called.
    .then(() => noteSolveRecorded(ctx.userId, accessLevel))
    .catch(() => undefined);
  ctx.send({
    type: "done",
    jobId: ctx.jobId,
    mode: ctx.mode,
    model: event.model,
    demo: event.demo,
    creditsUsed,
    creditBalance: access.fullAccess ? 999_999 : (access.exploreRemaining ?? 0),
    creditsLow:
      !access.fullAccess &&
      (access.answerTier === "partial" ||
        access.answerTier === "blocked" ||
        (access.exploreRemaining ?? 0) <= 1),
    fullAccess: access.fullAccess,
    plan: access.plan,
    planStatus: access.status,
    endsAt: access.endsAt?.toISOString() ?? null,
    exploreRemaining: access.exploreRemaining,
    solvesToday: access.solvesToday,
    answerTier: access.answerTier,
    partialAnswer: gated.partialAnswer,
    upgradePrompt: gated.upgradePrompt,
    upgradeRequired: gated.partialAnswer,
    usage: {
      inputTokens: event.inputTokens,
      outputTokens: event.outputTokens,
    },
    result: gated.result,
  });
}
