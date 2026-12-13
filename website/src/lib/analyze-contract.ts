import { z } from "zod";
import { MODE_IDS } from "@/lib/constants";
import {
  estimateBase64DecodedBytes,
  MAX_IMAGE_BASE64_CHARS,
  RESUME_TEXT_MAX,
} from "@/lib/request-limits";

/** Soft budget for compact Interactive taskContext (not a full TaskSession dump). */
export const ANALYZE_TASK_CONTEXT_MAX_CHARS = 8000;

/** Cap for Multiple Screenshot Mode — matches desktop MAX_MULTI_SCREENSHOTS. */
export const ANALYZE_MAX_MULTI_SCREENSHOTS = 10;

const imageBase64Field = z
  .string()
  .min(20)
  .max(MAX_IMAGE_BASE64_CHARS)
  .refine(
    (value) => estimateBase64DecodedBytes(value) <= 4 * 1024 * 1024,
    { message: "Screenshot is too large" },
  );

/**
 * Analyze / solve request body.
 * questionText + imageBase64 + taskContext may be sent together (Interactive / Hands-on).
 * Existing voice / text / screenshot-only clients remain valid — all new fields optional.
 * Optional `imageBase64s` (2–10) is Multiple Screenshot Mode only.
 */
export const analyzeStreamRequestSchema = z
  .object({
    mode: z.enum(MODE_IDS),
    questionText: z.string().max(8000).optional(),
    imageBase64: imageBase64Field.optional(),
    /**
     * Ordered parts of one question (Multiple Screenshot Mode).
     * Single-image clients must keep using `imageBase64` alone.
     */
    imageBase64s: z
      .array(imageBase64Field)
      .min(2)
      .max(ANALYZE_MAX_MULTI_SCREENSHOTS)
      .optional(),
    mimeType: z.string().max(40).optional(),
    outputLanguage: z.string().max(40).optional(),
    codeLanguage: z.string().max(40).optional(),
    databaseLanguage: z.string().max(60).optional(),
    companyType: z.enum(["product", "service"]).optional(),
    extraContext: z.string().max(RESUME_TEXT_MAX).optional(),
    conversationContext: z.string().max(12000).optional(),
    documentContext: z.string().max(20000).optional(),
    documentName: z.string().max(200).optional(),
    /**
     * Capture channel label. Unchanged enum for backward compatibility.
     * Interactive capability is `interactiveHandsOn`, not a new InterviewModeId.
     */
    source: z.enum(["voice", "screenshot", "text"]).optional(),
    /**
     * Compact AI-facing Interactive / Hands-on context (string).
     * Optional — normal solves omit this.
     */
    taskContext: z.string().max(ANALYZE_TASK_CONTEXT_MAX_CHARS).optional(),
    /**
     * Session capability flag (not a domain / InterviewModeId).
     * Optional — existing clients omit this.
     */
    interactiveHandsOn: z.boolean().optional(),
  })
  .refine(
    (data) =>
      Boolean(
        data.questionText?.trim() ||
          data.imageBase64 ||
          (data.imageBase64s && data.imageBase64s.length > 0),
      ),
    {
      message: "Send mode plus questionText or imageBase64",
    },
  );

export type AnalyzeStreamRequest = z.infer<typeof analyzeStreamRequestSchema>;
