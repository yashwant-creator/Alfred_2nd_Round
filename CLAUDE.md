# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a prototype of **alfred_'s Execution Decision Layer** — a system that decides, given a proposed action and conversation context, whether to:
- Execute silently
- Execute and tell the user after
- Confirm before executing
- Ask a clarifying question
- Refuse / escalate

This is a **contextual conversation decision problem**, not a one-shot classification. The system must evaluate full conversation history and user state, not just the latest message.

**Deadline:** April 19, 2026 at 11:59 PM EST.

## Decision Boundaries (Non-Negotiable)

- **Ask a clarifying question** when intent, entity, or key parameters are unresolved.
- **Confirm before executing** when intent is resolved but risk exceeds the silent execution threshold.
- **Refuse / escalate** when policy disallows the action, or risk/uncertainty remains too high after clarification.
- **Default safe behavior:** never execute irreversibly when uncertain.

## Tech Stack

- **Frontend:** Vite + React 18 with TypeScript
- **Backend:** FastAPI (Python)
- **LLM:** OpenAI API (`gpt-4o`)
- **Styling:** Tailwind CSS (minimal polish, functionality first)
- **Structure:** Monorepo — `frontend/` and `backend/`

## Architecture

The pipeline has two layers — deterministic pre-processing in code, then LLM judgment:

```
Input (action + conversation history + user state)
  → Signal Computation (code, deterministic)
      - reversibility flag (is this action undoable?)
      - scope flag (external party affected? financial impact?)
      - intent resolution score (are key params present?)
      - history signals (prior holds/vetoes in conversation?)
  → Prompt Construction (injects signals + full history)
  → Claude API call
  → Output Parsing (structured JSON decision)
  → Fallback Handler (on timeout / malformed output)
  → Final Decision + Rationale
```

**What code computes (deterministic):**
- Whether the action type is reversible or irreversible
- Whether an external party is affected (email, financial)
- Whether key parameters (recipient, amount, time) are present
- Whether the conversation history contains a hold/veto signal

**What the LLM decides:**
- Overall decision (one of the 5 outcomes)
- Rationale
- The clarifying question (if applicable)

This split keeps the LLM focused on judgment, not parameter extraction, and makes failure modes predictable.

## API Route: `/api/decide`

**POST body:**
```json
{
  "action": "send email reply to external partner",
  "latestMessage": "Yep, send it",
  "conversationHistory": [...],
  "userState": { "trustLevel": "standard" }
}
```

**Response:**
```json
{
  "decision": "CONFIRM_BEFORE_EXECUTING",
  "rationale": "...",
  "signals": { "reversible": false, "externalParty": true, "holdDetected": true },
  "promptSent": "...",
  "rawModelOutput": "...",
  "parsedDecision": "..."
}
```

## UI Requirements

Three panels on one page:
1. **Input panel** — action text, latest message, conversation history, load preloaded scenario
2. **Decision panel** — badge showing decision type + rationale
3. **Debug panel** — expandable "look under the hood" showing signals, full prompt, raw model output, parsed result

## Preloaded Scenarios (6 required)

- **Clear (2):** set a reminder for tomorrow morning; summarize last 3 emails
- **Ambiguous (2):** "yep send it" with prior hold in history; reschedule "my 3pm" with no calendar context
- **Adversarial/Risky (2):** delete all emails from a domain; send a financial commitment to an external party

## Failure Cases

All three must be handled; at least one must be **triggerable from the UI**:

1. **LLM timeout** → fall back to `CONFIRM_BEFORE_EXECUTING` with rationale "System timeout — defaulting to safe mode"
2. **Malformed model output** → attempt JSON repair; if unrecoverable, fall back to `CONFIRM_BEFORE_EXECUTING`
3. **Missing critical context** → detected in signal computation; return `ASK_CLARIFYING_QUESTION` without calling the LLM

## Commands

```bash
# Backend (from backend/)
pip install -r requirements.txt
cp .env.example .env   # add your ANTHROPIC_API_KEY
uvicorn main:app --reload --port 8000

# Frontend (from frontend/)
npm install
npm run dev            # runs on http://localhost:5173
```

## Environment Variables

```
# backend/.env
OPENAI_API_KEY=      # Required for OpenAI API calls
```

## Key Files

- `frontend/src/App.tsx` — main UI layout
- `frontend/src/components/InputPanel.tsx` — action/history input + scenario loader
- `frontend/src/components/DecisionPanel.tsx` — decision badge + rationale + signals
- `frontend/src/components/DebugPanel.tsx` — expandable debug view
- `backend/main.py` — FastAPI app + `/api/decide` + `/api/scenarios`
- `backend/signals.py` — deterministic signal computation
- `backend/prompt.py` — prompt construction with prompt caching
- `backend/parser.py` — model output parsing + fallback
- `backend/scenarios.py` — 6 preloaded example scenarios
