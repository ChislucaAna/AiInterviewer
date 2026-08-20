import test from "node:test";
import assert from "node:assert/strict";
import { cleanAnswer, demoQuestion, demoSummary, keywords, normalizeTopic, sentiment } from "../lib/interview.js";
import { researchTopic } from "../lib/llm.js";

test("normalizes and bounds user input", () => {
  assert.equal(normalizeTopic("  AI   at work  "), "AI at work");
  assert.equal(cleanAnswer("  A   thoughtful answer. "), "A thoughtful answer.");
  assert.equal(normalizeTopic("x".repeat(200)).length, 120);
});

test("demo questions stay anchored to the topic without generic keyword jumps", () => {
  assert.match(demoQuestion("remote work", 0), /remote work/i);
  const followUp = demoQuestion("turtles", 1, "I like animals because they are calming.");
  assert.match(followUp, /turtles/i);
  assert.doesNotMatch(followUp, /you mentioned animals/i);
});

test("analysis extracts repeated keywords and sentiment", () => {
  const answers = ["Automation is helpful and efficient.", "Automation creates a great opportunity."];
  assert.equal(keywords(answers)[0], "automation");
  assert.equal(sentiment(answers), "positive");
});

test("demo summary has assignment-ready structure", () => {
  const summary = demoSummary("AI", [
    { answer: "AI can improve creative work." },
    { answer: "Teams should consider the risk of over-reliance." },
    { answer: "Clear policies help people use it well." }
  ]);
  assert.ok(summary.overview);
  assert.ok(summary.themes.length > 0);
  assert.equal(summary.keyPoints.length, 3);
  assert.ok(summary.sentiment);
});

test("topic research requests web search and returns a saved briefing", async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.OPENAI_API_KEY;
  let requestBody;
  process.env.OPENAI_API_KEY = "test-key";
  globalThis.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({
        output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({
          brief: "Turtles are reptiles with distinctive shells and diverse aquatic and terrestrial adaptations.",
          angles: ["shell evolution", "navigation", "conservation", "human relationships"]
        }), annotations: [{ type: "url_citation", title: "Example source", url: "https://example.com/turtles" }] }] }]
      })
    };
  };
  try {
    const research = await researchTopic("turtles");
    assert.equal(requestBody.tools[0].type, "web_search");
    assert.equal(research.mode, "web");
    assert.match(research.brief, /reptiles/i);
    assert.equal(research.sources.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalKey;
  }
});

test("OpenRouter uses the free router and does not enable paid search by default", async () => {
  const originalFetch = globalThis.fetch;
  const saved = {
    provider: process.env.AI_PROVIDER,
    key: process.env.OPENROUTER_API_KEY,
    model: process.env.OPENROUTER_MODEL,
    search: process.env.OPENROUTER_WEB_SEARCH
  };
  let requestUrl;
  let requestBody;
  process.env.AI_PROVIDER = "openrouter";
  process.env.OPENROUTER_API_KEY = "test-openrouter-key";
  delete process.env.OPENROUTER_MODEL;
  delete process.env.OPENROUTER_WEB_SEARCH;
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestBody = JSON.parse(options.body);
    return { ok: true, json: async () => ({ output_text: JSON.stringify({
      brief: "A focused background briefing about turtles and their biology.",
      angles: ["evolution", "behavior", "ecology", "conservation"]
    }) }) };
  };
  try {
    const research = await researchTopic("turtles");
    assert.equal(requestUrl, "https://openrouter.ai/api/v1/responses");
    assert.equal(requestBody.model, "openrouter/free");
    assert.equal(requestBody.tools, undefined);
    assert.equal(research.mode, "model");
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of Object.entries({ AI_PROVIDER: saved.provider, OPENROUTER_API_KEY: saved.key, OPENROUTER_MODEL: saved.model, OPENROUTER_WEB_SEARCH: saved.search })) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});
