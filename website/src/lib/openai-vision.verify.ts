/**
 * Run: npx tsx src/lib/openai-vision.verify.ts
 */
import { getAiConfig, rejectsCustomTemperature } from "./ai";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

const cfg = getAiConfig();
assert(cfg.visionModel === cfg.lunaModel, "vision defaults to Luna when OPENAI_VISION_MODEL unset");

process.env.OPENAI_VISION_MODEL = "claude-sonnet-5-5";
const cfgBad = getAiConfig();
assert(cfgBad.visionModel === cfgBad.lunaModel, "non-OpenAI OPENAI_VISION_MODEL falls back to Luna");

delete process.env.OPENAI_VISION_MODEL;
process.env.OPENAI_LUNA_MODEL = "gpt-6-luna";
assert(getAiConfig().visionModel === "gpt-6-luna", "vision follows OPENAI_LUNA_MODEL");

assert(rejectsCustomTemperature("claude-sonnet-5-5"), "Sonnet must not receive a custom temperature");
assert(rejectsCustomTemperature("kimi-k3.1-pro"), "Kimi must not receive a custom temperature");
assert(rejectsCustomTemperature("gpt-6.1-sol"), "Sol must not receive a custom temperature");
assert(!rejectsCustomTemperature("gpt-4.1-mini"), "older GPT models can still set temperature");

console.log("openai-vision.verify: all checks passed");
