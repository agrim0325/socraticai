# AI Socratic Tutor with a Knowledge Tracing Model

A lightweight AI/ML tutor app that asks guiding questions instead of immediately giving answers. The resume-worthy twist is that the LLM handles the Socratic conversation, while a separate Knowledge Tracing model predicts what the student knows and does not know from their responses.

## Run locally

```bash
node server.mjs
```

Open `http://localhost:4173`.

The app works without an API key in offline prototype mode.

## Enable AI mode

Set an OpenAI API key before starting the server:

```bash
export OPENAI_API_KEY="your-api-key"
node server.mjs
```

Optional:

```bash
export OPENAI_MODEL="gpt-5.4-mini"
```

## System design

The project is designed as a small intelligent tutoring system, not just a chatbot.

1. **LLM conversational layer**: handles natural Socratic questioning.
2. **ML knowledge tracing component**: a Bayesian Knowledge Tracing-style model predicts concept-level mastery from student responses.
3. **Adaptive tutor policy**: follow-up questions are selected from the ML model's predictions, not just from LLM memory.
4. **Answer signal classifier**: extracts evidence such as confusion, causal reasoning, example testing, procedure reliance, and self-checking.
5. **Gap detector**: targets the weakest or most uncertain concept for the next turn.

The model code lives in [`public/model/student-model.js`](public/model/student-model.js).

## What it demonstrates

- Socratic tutoring flow that asks one guiding question at a time.
- Subject, level, and learning-goal conditioning.
- Knowledge Tracing model with concept mastery probabilities.
- Adaptive gap detection from student response signals.
- Policy-based follow-up question selection.
- LLM responses conditioned on the ML model's target concept and tutoring policy.
- Structured model output for reliable UI updates.
- Offline fallback so the prototype remains demoable.

## Resume-ready description

**AI Socratic Tutor with a Knowledge Tracing Model** - Built an intelligent tutoring system where an LLM handles Socratic questioning while a separate ML knowledge tracing layer predicts what the student knows from their responses. Implemented response-signal classification, Bayesian Knowledge Tracing-style mastery updates, concept-level gap detection, and policy-based follow-up selection so the tutor adapts its questions based on model predictions rather than only LLM conversation memory.
