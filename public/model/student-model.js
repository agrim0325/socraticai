export const concepts = {
  algebra: ["definition", "factoring", "equation solving", "checking"],
  physics: ["concept definition", "variable relationship", "formula selection", "unit reasoning"],
  coding: ["base case", "recursive step", "state tracing", "termination"],
  general: ["prior knowledge", "reasoning step", "evidence", "transfer"]
};

const signals = [
  { pattern: /\b(don't|do not|not sure|stuck|confused|no idea)\b/i, label: "confusion", weight: -0.18 },
  { pattern: /\bbecause|so that|therefore|means|implies\b/i, label: "causal reasoning", weight: 0.14 },
  { pattern: /\bexample|try|case|suppose\b/i, label: "example testing", weight: 0.1 },
  { pattern: /\bformula|rule|memorize|steps?\b/i, label: "procedure reliance", weight: -0.08 },
  { pattern: /\bcheck|verify|substitute|test\b/i, label: "self checking", weight: 0.16 }
];

export function detectDomain(subject) {
  const value = subject.toLowerCase();
  if (value.includes("algebra") || value.includes("quadratic") || value.includes("math")) return "algebra";
  if (value.includes("physics") || value.includes("force") || value.includes("acceleration")) return "physics";
  if (value.includes("code") || value.includes("program") || value.includes("recursion")) return "coding";
  return "general";
}

export function createStudentModel(subject) {
  const domain = detectDomain(subject);
  return Object.fromEntries(concepts[domain].map((concept) => [concept, 0.35]));
}

export function classifyAnswer(text) {
  const activeSignals = signals.filter((signal) => signal.pattern.test(text));
  const confidenceDelta = activeSignals.reduce((sum, signal) => sum + signal.weight, 0);
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const specificity = Math.min(0.16, words / 120);

  return {
    activeSignals: activeSignals.map((signal) => signal.label),
    confidenceDelta: confidenceDelta + specificity,
    isLowEvidence: words < 8,
    isConfused: activeSignals.some((signal) => signal.label === "confusion")
  };
}

export function updateKnowledgeTrace(model, evidence, turnIndex) {
  const next = { ...model };
  const conceptNames = Object.keys(next);
  const target = conceptNames[turnIndex % conceptNames.length];
  const prior = next[target];
  const learnRate = evidence.isConfused ? 0.04 : 0.12;
  const slipPenalty = evidence.isLowEvidence ? 0.08 : 0;
  const observed = Math.max(0.05, Math.min(0.95, prior + evidence.confidenceDelta - slipPenalty));

  next[target] = Math.max(0.05, Math.min(0.98, observed + (1 - observed) * learnRate));

  return {
    model: next,
    targetConcept: target,
    mastery: averageMastery(next)
  };
}

export function chooseTutoringPolicy(evidence, targetConcept, mastery) {
  if (evidence.isLowEvidence) {
    return {
      name: "Elicit prior knowledge",
      question: `What do you already know about ${targetConcept}, even if it is incomplete?`
    };
  }

  if (evidence.isConfused || mastery < 45) {
    return {
      name: "Diagnose misconception",
      question: `Which part of ${targetConcept} feels unclear: what it means, when to use it, or how to check it?`
    };
  }

  if (mastery < 70) {
    return {
      name: "Ask for reasoning",
      question: `Why does your next step follow from ${targetConcept}?`
    };
  }

  return {
    name: "Transfer challenge",
    question: `Can you make a new example where ${targetConcept} works, and one where it would fail?`
  };
}

export function averageMastery(model) {
  const values = Object.values(model);
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100);
}
