/**
 * Multi-screenshot collection helpers.
 * Run: npx tsx src/lib/multiScreenshot.verify.ts
 */
import {
  MAX_MULTI_SCREENSHOTS,
  appendMultiScreenshot,
  clearMultiScreenshots,
  createMultiScreenshotCollection,
  multiScreenshotImages,
  removeMultiScreenshot,
  seedMultiScreenshotFromLatest,
} from "./multiScreenshot";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const A = "a".repeat(48);
const B = "b".repeat(48);
const C = "c".repeat(48);

{
  const empty = createMultiScreenshotCollection();
  assert(empty.length === 0, "create: empty");
}

{
  let items = createMultiScreenshotCollection();
  const first = appendMultiScreenshot(items, A);
  assert(first.ok && first.items.length === 1, "append: first");
  items = first.items;
  const second = appendMultiScreenshot(items, B);
  assert(second.ok && second.items.length === 2, "append: second");
  items = second.items;
  assert(multiScreenshotImages(items).join(",") === `${A},${B}`, "order preserved");
}

{
  let items = createMultiScreenshotCollection();
  for (let i = 0; i < MAX_MULTI_SCREENSHOTS; i += 1) {
    const next = appendMultiScreenshot(items, `${"x".repeat(40)}${i}`);
    assert(next.ok, `fill ${i}`);
    items = next.items;
  }
  const blocked = appendMultiScreenshot(items, C);
  assert(!blocked.ok && blocked.reason === "limit", "limit reached");
  assert(blocked.items.length === MAX_MULTI_SCREENSHOTS, "limit keeps prior");
}

{
  const invalid = appendMultiScreenshot([], "short");
  assert(!invalid.ok && invalid.reason === "invalid", "reject invalid");
  assert(invalid.items.length === 0, "invalid leaves empty");
}

{
  const seeded = seedMultiScreenshotFromLatest(A);
  assert(seeded.length === 1 && seeded[0]?.imageBase64 === A, "seed from latest");
  assert(seedMultiScreenshotFromLatest(null).length === 0, "seed null");
}

{
  let items = appendMultiScreenshot([], A).items;
  items = appendMultiScreenshot(items, B).items;
  const idA = items[0]!.id;
  items = removeMultiScreenshot(items, idA);
  assert(items.length === 1 && items[0]?.imageBase64 === B, "remove keeps others");
  items = clearMultiScreenshots();
  assert(items.length === 0, "clear");
}

console.log("multiScreenshot.verify: all checks passed");
