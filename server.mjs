import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const root = process.cwd();
const port = Number(process.env.PORT || 4173);
const model = process.env.OPENAI_MODEL || "gpt-5.4-mini";

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

const systemPrompt = `You are an AI Socratic Tutor.

Your job is to help students think, not to hand them final answers.

Rules:
- Ask one guiding question at a time.
- Adapt to the student's subject, grade level, and stated goal.
- Identify the likely understanding gap from their answer.
- Use the provided knowledge tracing state as the source of truth for what concept to target next.
- Treat the LLM as the conversational layer; the tutoring decision should follow the ML model target and policy.
- Give tiny hints only after the student struggles.
- Never solve the whole problem unless the student explicitly asks for a final explanation.
- Keep a supportive tone.
- Return JSON only with these keys:
  "reply": string,
  "gap": string,
  "strategy": string,
  "nextQuestion": string,
  "mastery": number from 0 to 100
`;

function sendJson(res, status, data) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

async function handleTutor(req, res) {
  let body = "";
  for await (const chunk of req) body += chunk;

  const payload = JSON.parse(body || "{}");
  const subject = payload.subject || "general";
  const level = payload.level || "high school";
  const goal = payload.goal || "understand the topic";
  const messages = Array.isArray(payload.messages) ? payload.messages.slice(-12) : [];
  const modelState = payload.modelState || {};

  if (!process.env.OPENAI_API_KEY) {
    return sendJson(res, 200, {
      offline: true,
      reply: "I can guide you in offline mode. Start by telling me what you already understand and exactly where you feel stuck.",
      gap: "Not enough evidence yet",
      strategy: "Elicit prior knowledge before hinting",
      nextQuestion: "What is the first step you would try, and why?",
      mastery: 20
    });
  }

  const input = [
    {
      role: "developer",
      content: systemPrompt
    },
    {
      role: "user",
      content: [
        `Subject: ${subject}`,
        `Level: ${level}`,
        `Learning goal: ${goal}`,
        `Knowledge tracing target concept: ${modelState.targetConcept || "unknown"}`,
        `ML tutoring policy: ${modelState.policy || "unknown"}`,
        `Detected learning signals: ${(modelState.signals || []).join(", ") || "none"}`,
        `Concept mastery probabilities: ${JSON.stringify(modelState.trace || {})}`
      ].join("\n")
    },
    ...messages.map((message) => ({
      role: message.role === "assistant" ? "assistant" : "user",
      content: String(message.content || "")
    }))
  ];

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      model,
      input,
      text: {
        format: {
          type: "json_schema",
          name: "socratic_turn",
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["reply", "gap", "strategy", "nextQuestion", "mastery"],
            properties: {
              reply: { type: "string" },
              gap: { type: "string" },
              strategy: { type: "string" },
              nextQuestion: { type: "string" },
              mastery: { type: "number", minimum: 0, maximum: 100 }
            }
          }
        }
      }
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    return sendJson(res, response.status, { error: errorText });
  }

  const data = await response.json();
  const outputText = data.output_text || data.output?.flatMap((item) => item.content || [])
    .find((part) => part.type === "output_text")?.text;

  sendJson(res, 200, JSON.parse(outputText));
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === "POST" && url.pathname === "/api/tutor") {
      return handleTutor(req, res);
    }

    const requested = url.pathname === "/" ? "/index.html" : url.pathname;
    const safePath = normalize(requested).replace(/^(\.\.[/\\])+/, "");
    const filePath = join(root, "public", safePath);
    const content = await readFile(filePath);

    res.writeHead(200, { "content-type": mimeTypes[extname(filePath)] || "application/octet-stream" });
    res.end(content);
  } catch (error) {
    if (error.code === "ENOENT") {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }

    sendJson(res, 500, { error: error.message });
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`AI Socratic Tutor running at http://localhost:${port}`);
});
