import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import catalog from "../src/lib/productive/catalog.json" with { type: "json" };
const { outputFiles } = await build({
  entryPoints: [
    fileURLToPath(new URL("../src/lib/productive/score.ts", import.meta.url)),
  ],
  bundle: true,
  write: false,
  format: "esm",
});
const { scoreResponse, inspectAudio } = await import(
  "data:text/javascript;base64," +
    Buffer.from(outputFiles[0].text).toString("base64")
);
const score = (id, text) =>
  scoreResponse(
    catalog.prompts.find((p) => p.id === id),
    text,
  );
test("every prompt produces four weighted scores and detects copied prompts", () => {
  for (const prompt of catalog.prompts) {
    assert.throws(() => scoreResponse(prompt, prompt.prompt));
    const result = scoreResponse(
      prompt,
      "The dog ran across the grass with a red ball yesterday while the sun was shining.",
    );
    assert.equal(result.criteria.length, 4);
    assert.equal(
      result.criteria.reduce((n, c) => n + c.weight, 0),
      100,
    );
    assert.ok(
      result.criteria.every((c) => c.points >= 0 && c.points <= 4 && c.note),
    );
    assert.ok(result.total <= 50, prompt.id);
  }
});
test("email checks requested actions and common errors", () => {
  const good = score(
    "email-1",
    "Dear Nina, I apologize for sending the wrong lamp. Please return it using the enclosed label and we will send a replacement by Friday. Thank you for your patience.",
  );
  const weak = score(
    "email-1",
    "Hello Alex, we is sorry that the item you ordered arrived in poor condition today.",
  );
  assert.ok(good.total > weak.total);
  assert.equal(good.criteria[0].points, 4);
  assert.match(weak.criteria[0].note, /delivery date/);
  assert.match(weak.criteria[2].note, /agreement/);
});
test("short answers, opinions, repetitions and silence", () => {
  assert.ok(
    score("question-1", "I take the bus because it is cheaper than driving.")
      .total > score("question-1", "I take a bus to the city.").total,
  );
  assert.ok(
    score(
      "opinion-2",
      "I would prefer a shorter commute because it saves time. For example, last week I spent ten hours on the road that I could have spent at home with my family.",
    ).total > 70,
  );
  assert.ok(
    score("question-1", "I take the bus because bus bus bus bus bus bus.")
      .total <= 50,
  );
  assert.throws(() => inspectAudio(new Float32Array(16000)), /audible/);
  assert.equal(inspectAudio(new Float32Array(16000).fill(0.1)), 1);
});
