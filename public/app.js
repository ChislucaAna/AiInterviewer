const $ = (selector) => document.querySelector(selector);
const views = [$("#startView"), $("#interviewView"), $("#summaryView")];
let interview = null;

function show(view) {
  views.forEach((element) => { element.hidden = element !== view; });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function loading(active, message = "Thinking about your response...") { $("#loadingText").textContent = message; $("#loading").hidden = !active; }

async function request(path, options = {}) {
  const response = await fetch(path, { headers: { "Content-Type": "application/json" }, ...options });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Request failed");
  return payload;
}

function renderQuestion() {
  const number = interview.transcript.length + 1;
  $("#topicPill").textContent = interview.topic;
  $("#progressText").textContent = `${number} of ${interview.questionCount}`;
  $("#progressBar").style.width = `${(number / interview.questionCount) * 100}%`;
  $("#questionNumber").textContent = `Question ${String(number).padStart(2, "0")}`;
  $("#questionText").textContent = interview.currentQuestion;
  $("#answer").value = "";
  $("#charCount").textContent = "0 / 4000";
  show($("#interviewView"));
  setTimeout(() => $("#answer").focus(), 250);
}

function renderSummary() {
  const { summary } = interview;
  $("#summaryMeta").textContent = `${interview.questionCount} questions about ${interview.topic}`;
  $("#overview").textContent = summary.overview;
  $("#sentiment").textContent = summary.sentiment;
  $("#themes").replaceChildren(...summary.themes.map((theme) => Object.assign(document.createElement("span"), { textContent: theme })));
  $("#keywords").replaceChildren(...summary.keywords.map((word) => Object.assign(document.createElement("span"), { textContent: word })));
  $("#keyPoints").replaceChildren(...summary.keyPoints.map((point) => Object.assign(document.createElement("li"), { textContent: point })));
  show($("#summaryView"));
}

$("#startForm").addEventListener("submit", async (event) => {
  event.preventDefault(); $("#startError").textContent = ""; loading(true, "Researching your topic before the interview...");
  const data = new FormData(event.currentTarget);
  try {
    interview = await request("/api/interviews", { method: "POST", body: JSON.stringify({ topic: data.get("topic"), questionCount: Number(data.get("questionCount")) }) });
    renderQuestion();
  } catch (error) { $("#startError").textContent = error.message; } finally { loading(false); }
});

$("#answerForm").addEventListener("submit", async (event) => {
  event.preventDefault(); $("#answerError").textContent = ""; loading(true, "Tailoring the next question to your response...");
  try {
    interview = await request(`/api/interviews/${interview.id}/answer`, { method: "POST", body: JSON.stringify({ answer: $("#answer").value }) });
    interview.status === "complete" ? renderSummary() : renderQuestion();
  } catch (error) { $("#answerError").textContent = error.message; } finally { loading(false); }
});

$("#answer").addEventListener("input", (event) => { $("#charCount").textContent = `${event.target.value.length} / 4000`; });
document.querySelectorAll("[data-topic]").forEach((button) => button.addEventListener("click", () => { $("#topic").value = button.dataset.topic; $("#topic").focus(); }));
$("#exitButton").addEventListener("click", () => { if (confirm("Leave this interview? Your progress is still saved locally.")) show($("#startView")); });
$("#restartButton").addEventListener("click", () => { interview = null; $("#topic").value = ""; show($("#startView")); });
$("#downloadButton").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(interview, null, 2)], { type: "application/json" });
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `interview-${interview.id.slice(0, 8)}.json` });
  link.click(); URL.revokeObjectURL(link.href);
});

request("/api/health").then(({ mode, provider }) => { $("#modeLabel").textContent = mode === "ai" ? `${provider === "openrouter" ? "OpenRouter" : "OpenAI"} connected` : "Demo mode ready"; }).catch(() => { $("#modeLabel").textContent = "Connection unavailable"; });
