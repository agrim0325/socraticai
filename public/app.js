import {
  averageMastery,
  chooseTutoringPolicy,
  classifyAnswer,
  createStudentModel,
  updateKnowledgeTrace
} from "./model/student-model.js";

const messagesEl = document.querySelector("#messages");
const form = document.querySelector("#chatForm");
const input = document.querySelector("#studentInput");
const subjectEl = document.querySelector("#subject");
const levelEl = document.querySelector("#level");
const goalEl = document.querySelector("#goal");
const gapText = document.querySelector("#gapText");
const strategyText = document.querySelector("#strategyText");
const modelText = document.querySelector("#modelText");
const masteryValue = document.querySelector("#masteryValue");
const masteryBar = document.querySelector("#masteryBar");
const modeStatus = document.querySelector("#modeStatus");

const state = {
  messages: [
    {
      role: "assistant",
      content: "I will use a knowledge tracing model to estimate what you know, then ask one Socratic question. What are you trying to understand today?"
    }
  ],
  mastery: 20,
  studentModel: createStudentModel("Algebra"),
  modelState: {
    targetConcept: "prior knowledge",
    policy: "Elicit prior knowledge",
    signals: [],
    trace: createStudentModel("Algebra")
  }
};

function renderMessages() {
  messagesEl.innerHTML = state.messages.map((message) => `
    <div class="message ${message.role === "assistant" ? "tutor" : "student"}">
      <strong>${message.role === "assistant" ? "Tutor" : "You"}</strong>
      ${escapeHtml(message.content)}
    </div>
  `).join("");
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function updateInsights({ gap, strategy, mastery }) {
  if (gap) gapText.textContent = gap;
  if (strategy) strategyText.textContent = strategy;
  if (Number.isFinite(mastery)) {
    state.mastery = Math.max(0, Math.min(100, Math.round(mastery)));
    masteryValue.textContent = `${state.mastery}%`;
    masteryBar.style.width = `${state.mastery}%`;
  }
}

function resetModelIfSubjectChanged() {
  const conceptNames = Object.keys(state.studentModel).join("|");
  const nextModel = createStudentModel(subjectEl.value);
  const nextConceptNames = Object.keys(nextModel).join("|");

  if (conceptNames !== nextConceptNames) {
    state.studentModel = nextModel;
    state.modelState = {
      targetConcept: "prior knowledge",
      policy: "Elicit prior knowledge",
      signals: [],
      trace: nextModel
    };
    updateModelReadout();
  }
}

function updateModelReadout(targetConcept = "prior knowledge", signals = []) {
  const ranked = Object.entries(state.studentModel)
    .sort((a, b) => a[1] - b[1])
    .map(([concept, value]) => `${concept}: ${Math.round(value * 100)}%`);

  modelText.textContent = `Target: ${targetConcept}. Signals: ${signals.length ? signals.join(", ") : "none yet"}. Trace: ${ranked.join(" | ")}`;
}

function runKnowledgeTracing(studentText) {
  const evidence = classifyAnswer(studentText);
  const trace = updateKnowledgeTrace(state.studentModel, evidence, state.messages.length);
  const policy = chooseTutoringPolicy(evidence, trace.targetConcept, trace.mastery);

  state.studentModel = trace.model;
  state.modelState = {
    targetConcept: trace.targetConcept,
    policy: policy.name,
    signals: evidence.activeSignals,
    trace: trace.model
  };

  updateModelReadout(trace.targetConcept, evidence.activeSignals);

  return { evidence, trace, policy };
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function offlineTutorTurn(studentText) {
  resetModelIfSubjectChanged();

  const { evidence, trace, policy } = runKnowledgeTracing(studentText);

  const gap = evidence.isConfused
    ? `Likely misconception around ${trace.targetConcept}`
    : `Needs stronger evidence for ${trace.targetConcept}`;

  return {
    reply: `The knowledge tracing model is targeting ${trace.targetConcept}. ${policy.question}`,
    gap,
    strategy: policy.name,
    nextQuestion: policy.question,
    mastery: trace.mastery
  };
}

async function getTutorTurn() {
  resetModelIfSubjectChanged();

  try {
    const lastStudent = [...state.messages].reverse().find((message) => message.role === "user");
    const { evidence, trace, policy } = runKnowledgeTracing(lastStudent?.content || "");

    const response = await fetch("/api/tutor", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        subject: subjectEl.value,
        level: levelEl.value,
        goal: goalEl.value,
        modelState: state.modelState,
        messages: state.messages
      })
    });

    if (!response.ok) throw new Error("Tutor request failed");
    const data = await response.json();
    modeStatus.textContent = data.offline ? "Offline mode" : "AI mode";

    if (data.offline) {
      data.reply = `The knowledge tracing model is targeting ${trace.targetConcept}. ${policy.question}`;
      data.gap = evidence.isConfused
        ? `Likely misconception around ${trace.targetConcept}`
        : `Needs stronger evidence for ${trace.targetConcept}`;
      data.strategy = policy.name;
    } else {
      data.strategy = `${policy.name} via LLM Socratic layer`;
    }

    data.mastery = Math.round((data.mastery + trace.mastery) / 2);
    data.gap = `${data.gap} | ML target: ${trace.targetConcept}`;

    return data;
  } catch {
    modeStatus.textContent = "Offline mode";
    const lastStudent = [...state.messages].reverse().find((message) => message.role === "user");
    return offlineTutorTurn(lastStudent?.content || "");
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;

  input.value = "";
  state.messages.push({ role: "user", content: text });
  renderMessages();

  const pending = { role: "assistant", content: "Thinking about the smallest useful question..." };
  state.messages.push(pending);
  renderMessages();

  const tutorTurn = await getTutorTurn();
  pending.content = tutorTurn.reply || tutorTurn.nextQuestion;
  updateInsights(tutorTurn);
  renderMessages();
});

document.querySelectorAll("[data-prompt]").forEach((button) => {
  button.addEventListener("click", () => {
    input.value = button.dataset.prompt;
    input.focus();
  });
});

renderMessages();
updateInsights({ mastery: averageMastery(state.studentModel) });
updateModelReadout();
