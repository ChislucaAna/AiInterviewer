const STOP_WORDS = new Set([
  "about", "after", "again", "also", "because", "been", "being", "between", "and",
  "could", "from", "have", "into", "just", "more", "most", "other", "over",
  "really", "some", "such", "than", "that", "their", "there", "these", "they",
  "this", "those", "through", "very", "what", "when", "where", "which", "while", "the",
  "with", "would", "your", "you", "were", "will", "them", "then"
]);

export function normalizeTopic(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
}

export function cleanAnswer(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 4000);
}

export function keywords(answers, limit = 6) {
  const counts = new Map();
  answers.join(" ").toLowerCase().match(/[a-z][a-z'-]{2,}/g)?.forEach((word) => {
    if (!STOP_WORDS.has(word)) counts.set(word, (counts.get(word) ?? 0) + 1);
  });
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([word]) => word);
}

export function sentiment(answers) {
  const positive = /\b(good|great|helpful|benefit|improve|love|positive|efficient|opportunity|confident|success)\b/gi;
  const negative = /\b(bad|hard|risk|concern|worry|negative|difficult|problem|fail|frustrat\w*)\b/gi;
  const text = answers.join(" ");
  const score = (text.match(positive)?.length ?? 0) - (text.match(negative)?.length ?? 0);
  return score > 1 ? "positive" : score < -1 ? "concerned" : "balanced";
}

export function demoQuestion(topic, turn, previousAnswer = "") {
  const questions = [
    `Which aspect of ${topic} interests you most - its real-world behavior, its wider significance, or your own experience with it - and what sparked that interest?`,
    previousAnswer
      ? `Thinking about the example or viewpoint you just shared, what detail do people commonly overlook when discussing ${topic}?`
      : `What is one concrete example that shaped how you think about ${topic}?`,
    `What tension, unanswered question, or surprising feature of ${topic} deserves more attention?`,
    `How has your view of ${topic} changed as you have learned or experienced more, and what caused that change?`,
    `If someone wanted to understand ${topic} beyond the basics, what should they investigate first, and why?`
  ];
  return questions[Math.min(turn, questions.length - 1)];
}

export function demoSummary(topic, transcript) {
  const answers = transcript.map((entry) => entry.answer);
  const topKeywords = keywords(answers);
  const keyPoints = transcript.slice(0, 4).map((entry) => {
    const sentence = entry.answer.split(/(?<=[.!?])\s+/)[0];
    return sentence.length > 180 ? `${sentence.slice(0, 177)}...` : sentence;
  });
  return {
    overview: `The participant described a ${sentiment(answers)} perspective on ${topic}, combining personal observations with opportunities and trade-offs.`,
    themes: topKeywords.slice(0, 4),
    keyPoints,
    sentiment: sentiment(answers),
    keywords: topKeywords
  };
}

export function isValidInterview(value) {
  return value && typeof value.id === "string" && typeof value.topic === "string" &&
    Number.isInteger(value.questionCount) && value.questionCount >= 3 && value.questionCount <= 5 &&
    Array.isArray(value.transcript);
}
