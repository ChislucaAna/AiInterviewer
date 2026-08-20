# AI Interviewer

AI Interviewer is a small, polished web application that conducts a short AI-powered interview on a topic selected by the user. It prepares a topic briefing, asks 3-5 sequential questions, adapts later questions to previous answers, produces a structured summary, and saves the complete result as JSON.

The project was built as a focused take-home assignment. It deliberately uses a lightweight, dependency-free Node.js architecture so reviewers can run it immediately.

## Features

- User-defined interview topics
- Configurable interviews with 3, 4, or 5 questions
- Topic briefing generated before the interview
- Specific follow-up questions informed by the briefing and conversation history
- One-question-at-a-time responsive web interface
- Final overview, themes, key points, sentiment, and keywords
- Automatic server-side JSON persistence after every turn
- Downloadable transcript, research brief, and summary
- OpenRouter and OpenAI provider support
- Deterministic offline demo mode when no API key is configured
- Graceful fallback when a provider is unavailable or rate-limited
- Input validation, request-size limits, timeouts, and safe file naming

## Assignment requirements

| Requirement | Implementation |
| --- | --- |
| Start an interview on a chosen topic | Topic form on the opening screen |
| Generate 3-5 sequential questions | Configurable question count and server-controlled interview state |
| Collect answers interactively | One-question-at-a-time web conversation |
| Produce an AI-generated summary | Structured overview, themes, key points, sentiment, and keywords |
| Store transcript and summary | JSON files in `data/interviews/` plus browser download |
| Optional analysis | Sentiment and keyword extraction |

## Technology

- Node.js 20+
- Standard Node.js HTTP server - no runtime packages required
- Vanilla HTML, CSS, and JavaScript
- OpenRouter Responses API or OpenAI Responses API
- Node's built-in test runner
- JSON file persistence

## Quick start

No dependency installation is required.

```powershell
cd "path\to\ai-interviewer"
npm start
```

Open [http://localhost:3000](http://localhost:3000). Without an API key, the application starts in demo mode and remains fully usable.

## Provider setup

### Option 1: OpenRouter

Create an API key at [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys), then run:

```powershell
$env:AI_PROVIDER="openrouter"
$env:OPENROUTER_API_KEY="your-openrouter-key"
npm start
```

The default model is `openrouter/free`, which routes requests to an available free model. Live web search is disabled by default because OpenRouter bills search separately. The app still creates a topic briefing from the selected model's knowledge.

To select another OpenRouter model:

```powershell
$env:OPENROUTER_MODEL="provider/model-name"
```

To enable OpenRouter live web search after adding credits:

```powershell
$env:OPENROUTER_WEB_SEARCH="true"
```

### Option 2: OpenAI

```powershell
$env:AI_PROVIDER="openai"
$env:OPENAI_API_KEY="your-openai-key"
npm start
```

The default OpenAI model is `gpt-5.4-mini`. OpenAI mode enables its web-search tool for the initial topic briefing.

### Configuration reference

| Variable | Default | Purpose |
| --- | --- | --- |
| `AI_PROVIDER` | Inferred from the available key | `openrouter` or `openai` |
| `OPENROUTER_API_KEY` | None | OpenRouter authentication |
| `OPENROUTER_MODEL` | `openrouter/free` | OpenRouter model slug |
| `OPENROUTER_WEB_SEARCH` | `false` | Enable separately billed OpenRouter web search |
| `OPENAI_API_KEY` | None | OpenAI authentication |
| `OPENAI_MODEL` | `gpt-5.4-mini` | OpenAI model name |
| `PORT` | `3000` | Local server port |

Environment variables set with `$env:...` last for the current PowerShell session. Never commit or share API keys.

## Testing

Run the complete test suite:

```powershell
npm test
```

The tests cover input normalization, topic-focused fallback questions, keyword and sentiment analysis, summary structure, OpenAI web-search configuration, and OpenRouter routing.

## Architecture

```text
Browser UI
   |
   v
Node HTTP API
   |-- interview state and deterministic controller
   |-- model gateway (OpenRouter / OpenAI / demo fallback)
   |-- topic briefing and adaptive question generation
   `-- JSON persistence
```

All model access is isolated in `lib/llm.js`. The server, rather than the model, owns the question count, interview status, transcript, and transition to the summary. This prevents the model from controlling the workflow and makes provider replacement straightforward.

One topic-briefing request is made when the interview begins. Each later question receives the briefing and transcript, allowing it to remain specific without repeating research on every turn. Each interview is persisted after every response so progress remains inspectable.

The implementation intentionally excludes RAG infrastructure, databases, background workers, authentication, and voice functionality because they are unnecessary for the requested mini application.

## Project structure

```text
ai-interviewer/
|-- data/interviews/       Generated interview JSON files
|-- lib/interview.js       Validation, fallback questions, and local analysis
|-- lib/llm.js             Provider configuration, research, questions, summary
|-- public/index.html      Application markup
|-- public/styles.css      Responsive visual design
|-- public/app.js          Browser state and API interactions
|-- test/interview.test.js Automated tests
|-- server.js              HTTP API, static server, and persistence
|-- .env.example           Configuration reference
`-- package.json           Project metadata and scripts
```

## API endpoints

- `GET /api/health` - current provider, model, and connection mode
- `POST /api/interviews` - create an interview with `{ "topic": "...", "questionCount": 4 }`
- `POST /api/interviews/:id/answer` - submit `{ "answer": "..." }`
- `GET /api/interviews/:id` - retrieve the current interview

## Data and privacy

Interview files are stored locally under `data/interviews/` and may contain user-provided text. Generated JSON files and `.env` are excluded by `.gitignore`. API keys remain server-side and are never sent to browser code or written to interview files.

For a production deployment, persistent storage should be encrypted and protected with authentication, access controls, retention rules, and a deletion workflow.

## Troubleshooting

- **The header says "Demo mode ready":** set a provider key before starting the server, then restart it.
- **HTTP 401:** verify that the selected provider and key match.
- **HTTP 429:** the provider has rejected the request because of quota, credits, or rate limits. Check the provider dashboard or use OpenRouter's free router.
- **Port already in use:** set another port, for example `$env:PORT="3001"`, and open the corresponding URL.
- **A provider request fails:** the application logs the provider error and continues using its deterministic fallback.
- **Configuration changed while running:** stop with `Ctrl+C` and run `npm start` again.

## Known limitations

- JSON persistence is intended for local evaluation, not concurrent production traffic.
- Free OpenRouter models can vary in quality, latency, and availability.
- Model output is non-deterministic and provider-dependent.
- Offline fallback questions are topic-focused but cannot contain researched facts.
- The application does not include user accounts, cloud deployment, or voice input.
