import http from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { cleanAnswer, isValidInterview, normalizeTopic } from "./lib/interview.js";
import { activeProvider, generateQuestion, generateSummary, researchTopic } from "./lib/llm.js";

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, "public");
const DATA = join(ROOT, "data", "interviews");
const PORT = Number(process.env.PORT) || 3000;
const interviews = new Map();

const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml" };

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}

async function body(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 20_000) throw new Error("Request too large");
  }
  return raw ? JSON.parse(raw) : {};
}

async function persist(interview) {
  await mkdir(DATA, { recursive: true });
  await writeFile(join(DATA, `${interview.id}.json`), JSON.stringify(interview, null, 2), "utf8");
}

function publicView(interview) {
  return { ...interview, currentQuestion: interview.currentQuestion ?? null };
}

async function api(req, res, url) {
  if (req.method === "GET" && url.pathname === "/api/health") {
    const provider = activeProvider();
    return send(res, 200, { ok: true, mode: provider.configured ? "ai" : "demo", provider: provider.name, model: provider.model, liveWebResearch: provider.liveWebResearch });
  }
  if (req.method === "POST" && url.pathname === "/api/interviews") {
    const input = await body(req);
    const topic = normalizeTopic(input.topic);
    const questionCount = Number(input.questionCount);
    if (topic.length < 3 || !Number.isInteger(questionCount) || questionCount < 3 || questionCount > 5) {
      return send(res, 400, { error: "Enter a topic and choose 3 to 5 questions." });
    }
    const interview = { id: randomUUID(), topic, questionCount, status: "active", transcript: [], summary: null, research: null, createdAt: new Date().toISOString(), completedAt: null };
    interview.research = await researchTopic(topic);
    const generated = await generateQuestion({ ...interview, turn: 0 });
    interview.currentQuestion = generated.text;
    interview.modelMode = generated.mode;
    interviews.set(interview.id, interview);
    await persist(interview);
    return send(res, 201, publicView(interview));
  }
  const match = url.pathname.match(/^\/api\/interviews\/([0-9a-f-]+)(?:\/answer)?$/);
  if (!match) return false;
  const interview = interviews.get(match[1]);
  if (!interview || !isValidInterview(interview)) return send(res, 404, { error: "Interview not found." });
  if (req.method === "GET") return send(res, 200, publicView(interview));
  if (req.method === "POST" && url.pathname.endsWith("/answer")) {
    if (interview.status !== "active") return send(res, 409, { error: "This interview is already complete." });
    const input = await body(req);
    const answer = cleanAnswer(input.answer);
    if (answer.length < 2) return send(res, 400, { error: "Please provide an answer before continuing." });
    interview.transcript.push({ question: interview.currentQuestion, answer, answeredAt: new Date().toISOString() });
    if (interview.transcript.length >= interview.questionCount) {
      interview.summary = await generateSummary(interview.topic, interview.transcript);
      interview.status = "complete";
      interview.completedAt = new Date().toISOString();
      interview.currentQuestion = null;
    } else {
      const generated = await generateQuestion({ ...interview, turn: interview.transcript.length });
      interview.currentQuestion = generated.text;
      interview.modelMode = generated.mode;
    }
    await persist(interview);
    return send(res, 200, publicView(interview));
  }
  return false;
}

async function serveFile(req, res, url) {
  const relative = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
  if (!/^[\w./-]+$/.test(relative) || relative.includes("..")) return send(res, 404, { error: "Not found" });
  const path = join(PUBLIC, relative);
  try {
    await readFile(path);
    res.writeHead(200, { "Content-Type": types[extname(path)] || "application/octet-stream", "Cache-Control": "no-cache" });
    createReadStream(path).pipe(res);
  } catch {
    send(res, 404, { error: "Not found" });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (url.pathname.startsWith("/api/")) {
      const handled = await api(req, res, url);
      if (handled === false) send(res, 404, { error: "Not found" });
    } else await serveFile(req, res, url);
  } catch (error) {
    console.error(error);
    send(res, error instanceof SyntaxError ? 400 : 500, { error: error instanceof SyntaxError ? "Invalid JSON." : "Something went wrong. Please try again." });
  }
});

server.listen(PORT, () => console.log(`AI Interviewer running at http://localhost:${PORT}`));
