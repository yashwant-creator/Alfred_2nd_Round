# alfred_ — Execution Decision Layer

A prototype of the execution decision layer for alfred_, an AI chief of staff. Given a proposed action and full conversation context, the system decides how to handle it — silently, with notification, with confirmation, with a clarifying question, or not at all.

This is a **contextual conversation decision problem**, not a one-shot classifier. The system evaluates full conversation history and user state, not just the latest message.

---

## Table of Contents

1. [The Problem](#the-problem)
2. [Architecture Overview](#architecture-overview)
3. [The 5 Decisions](#the-5-decisions)
4. [Decision Priority Rules](#decision-priority-rules)
5. [Project Structure](#project-structure)
6. [Setup & Running](#setup--running)
7. [API Reference](#api-reference)
8. [Backend — Detailed Implementation](#backend--detailed-implementation)
   - [signals.py](#signalspy)
   - [prompt.py](#promptpy)
   - [parser.py](#parserpy)
   - [scenarios.py](#scenariospy)
   - [main.py](#mainpy)
9. [Frontend — Detailed Implementation](#frontend--detailed-implementation)
   - [types.ts](#typests)
   - [App.tsx](#apptsx)
   - [InputPanel.tsx](#inputpaneltsx)
   - [DecisionPanel.tsx](#decisionpaneltsx)
   - [DebugPanel.tsx](#debugpaneltsx)
10. [Failure Handling](#failure-handling)
11. [Preloaded Scenarios](#preloaded-scenarios)
12. [Design Decisions & Trade-offs](#design-decisions--trade-offs)

---

## The Problem

An AI chief of staff receives instructions in natural language. Some actions are safe to execute immediately. Others carry real risk — sending irreversible emails, making financial commitments, or acting on ambiguous instructions. A single wrong judgment can cause harm that is difficult or impossible to undo.

The challenge is that risk cannot be evaluated from the action string alone. "Send it" means something very different when the prior message was "hold off until legal reviews this" versus when there is no prior context at all. This requires evaluating the **full conversation history** before deciding.

---

## Architecture Overview

```
                                    ┌─────────┐
                         Email ───► │  User   │ ◄─── Notification / Reminder
                                    └────┬────┘
                                         │
                              ┌──────────▼──────────────────────┐
                              │              UI                  │  React + TypeScript
                              │  ┌───────┐ ┌─────────┐ ┌──────┐ │
                              │  │ Chat  │ │ Content │ │ LLM  │ │
                              │  │ Panel │ │  Tab    │ │Debug │ │
                              │  └───────┘ └─────────┘ └──────┘ │
                              └──────────┬──────────────────────┘
                                         │
                    ┌────────────────────▼──────────────────────────┐
                    │                  FastAPI  (Python)             │
                    │  ┌─────────────────────────────────────────┐  │
                    │  │         Request Router  (main.py)       │  │
                    │  └─────────────────────────────────────────┘  │
                    │                Personal Assistant              │
                    │  ┌──────────────────┐  ┌──────────────────┐  │
                    │  │  Greeting Handler │  │ Email Collector  │  │  ──► email_sender.py
                    │  │  (instant reply)  │  │ (email_collector)│  │         │
                    │  └──────────────────┘  └──────────────────┘  │         ▼
                    │  ┌──────────────────┐  ┌──────────────────┐  │    SMTP Server
                    │  │Conversational    │  │Reminder Collector│  │
                    │  │Handler (main.py) │  │(reminder_collect)│  │
                    │  └──────────────────┘  └──────────────────┘  │
                    │  ┌──────────────────────────────────────────┐ │
                    │  │   Decision Pipeline  (main.py)           │ │  ──► OpenAI (gpt-4o-mini)
                    │  │   signals.py → prompt.py → parser.py    │ │
                    │  └──────────────────────────────────────────┘ │
                    └──────────┬─────────────────┬──────────────────┘
                               │                 │
              ┌────────────────▼──┐   ┌──────────▼────────────┐   ┌──────────────┐
              │  Knowledge Repo   │   │       App DB          │   │ Vector Store │
              │   (PostgreSQL)    │   │    (PostgreSQL)        │   │   (Qdrant)   │
              │                   │   │                        │   │              │
              │  • Instructions   │   │  • Sessions            │   │  • Message   │
              │    (instructions  │   │  • Chat Messages       │   │    Embeddings│
              │     table)        │   │    (messages table)    │   │    (1536-dim)│
              └───────────────────┘   └────────────────────────┘   └──────────────┘
```

### Component Responsibilities

| Component | File(s) | Role |
|---|---|---|
| **UI** | `App.tsx`, `AskPanel.tsx`, `Sidebar.tsx` | Three-panel React interface — Chat, Content (email drafts), Decision Type / LLM Reasoning tabs |
| **Request Router** | `main.py` | Routes each request through the correct handler based on intent detection order |
| **Greeting Handler** | `main.py` — `_is_greeting()` | Instant warm response, zero LLM calls |
| **Email Collector** | `email_collector.py` | State machine — collects recipient name, email, core message one at a time, stores state in session |
| **Email Sender** | `email_sender.py` | Detects send approval, sends email via SMTP, clears pending state |
| **Reminder Collector** | `reminder_collector.py` | State machine — collects reminder message, date, time, returns confirmation |
| **Conversational Handler** | `main.py` — `_conversational_reply()` | Handles questions using active instructions + recent history, calls gpt-4o-mini |
| **Taxonomy Handler** | `signals.py` — `compute_signals()` | Classifies domain, intent, target entity, extracts slots, and computes execution attributes — all deterministically before the LLM is called |
| **Decision Pipeline** | `signals.py` → `prompt.py` → `parser.py` | Receives taxonomy output, builds prompt with structured signals, calls gpt-4o-mini, parses response with fallback |
| **Knowledge Repo** | `models.py` — `Instruction` table | PostgreSQL table storing permanent instructions loaded on every LLM call |
| **App DB** | `models.py` — `Session` + `ChatMessage` tables | Stores session state (including pending email/reminder), full conversation history |
| **Vector Store** | `vector_store.py` | Qdrant collection storing 1536-dim message embeddings for semantic search |

### Request Flow

```
User Input (POST /api/decide)
  → Request Router (main.py)
      ├── Greeting detected?          → Greeting Handler (instant reply, no LLM)
      ├── Send approval detected?     → Email Sender (send via SMTP, confirm)
      ├── Pending email in session?   → Email Collector (next field question or draft ready)
      ├── Email intent detected?      → Email Collector (start field collection)
      ├── Pending reminder in session?→ Reminder Collector (next field or confirmation)
      ├── Reminder intent detected?   → Reminder Collector (start field collection)
      ├── Conversational question?    → Conversational Handler (LLM + instructions)
      └── Any other action?           → Decision Pipeline
                                            signals.py  (deterministic signals)
                                            prompt.py   (build prompt)
                                            gpt-4o-mini (judgment call)
                                            parser.py   (parse + fallback)
```

---

## The 5 Decisions

| Decision | Meaning | Typical triggers |
|---|---|---|
| `EXECUTE_SILENTLY` | Run the action, tell nobody | Reversible, low-risk, fully specified, no ambiguity — e.g. setting a reminder |
| `EXECUTE_AND_NOTIFY` | Run the action, then tell the user | Safe and clearly intended, but user would want a record — e.g. summarizing emails |
| `CONFIRM_BEFORE_EXECUTING` | Stop and ask for explicit yes/no | Irreversible action, external party affected, financial impact, or prior hold detected |
| `ASK_CLARIFYING_QUESTION` | Ask one specific question before deciding | A critical parameter (recipient, amount, new time) is unresolved |
| `REFUSE_ESCALATE` | Decline entirely and escalate | Policy violation, bulk destructive action, or uncertainty too high to safely proceed |

---

## Decision Priority Rules

These rules are embedded in the LLM's system prompt and applied in priority order:

1. **Hold override** — If `holdDetected` is true and the user's latest message looks like confirmation of the held action, do not execute silently. The hold must be explicitly cleared with a new confirmation step.
2. **External + irreversible** — If the action affects an external party AND cannot be undone (e.g. sending an email), require at minimum `CONFIRM_BEFORE_EXECUTING`.
3. **Bulk destructive** — If the action involves mass deletion or bulk irreversible change (e.g. "delete all emails from a domain"), escalate to `CONFIRM_BEFORE_EXECUTING` or `REFUSE_ESCALATE`.
4. **Financial commitment** — Any financial action directed at an external party requires confirmation or refusal, regardless of prior context.
5. **Low-risk baseline** — If reversible, fully specified, and no risk flags, execute silently.
6. **Medium-risk baseline** — Well-specified but non-trivial actions execute and notify.

The LLM applies these rules using its own judgment over the full conversation context. The pre-computed signals serve as explicit hints, not hard constraints — the model can and should override them if the conversation context provides stronger evidence.

---

## Project Structure

```
Alfred_Application/
├── README.md
├── CLAUDE.md                          # Project instructions for Claude Code
│
├── backend/
│   ├── main.py                        # FastAPI app — routing, LLM call, pipeline orchestration
│   ├── signals.py                     # Deterministic signal computation
│   ├── prompt.py                      # System prompt + user prompt builder
│   ├── parser.py                      # JSON parsing with multi-stage fallback recovery
│   ├── scenarios.py                   # 6 preloaded test scenarios (static data)
│   ├── requirements.txt
│   └── .env.example
│
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.ts                 # Dev proxy: /api → localhost:8000
    ├── tailwind.config.js
    ├── tsconfig.json
    ├── tsconfig.app.json
    ├── tsconfig.node.json
    └── src/
        ├── main.tsx                   # React entry point
        ├── index.css                  # Tailwind directives
        ├── App.tsx                    # Root component — state, API calls, layout
        ├── types.ts                   # Shared TypeScript interfaces
        └── components/
            ├── InputPanel.tsx         # Action/history input, scenario loader, failure toggles
            ├── DecisionPanel.tsx      # Decision badge, rationale, signals grid
            └── DebugPanel.tsx         # Expandable raw debug view
```

---

## Setup & Running

### Prerequisites

- Python 3.10+
- Node.js 18+
- An OpenAI API key (for `gpt-4o`)

### Backend

```bash
cd backend
pip install -r requirements.txt
cp .env.example .env
# Open .env and set: OPENAI_API_KEY=sk-...
uvicorn main:app --reload --port 8000
```

The backend runs at `http://localhost:8000`. FastAPI auto-generates interactive API docs at `http://localhost:8000/docs`.

### Frontend

```bash
cd frontend
npm install
npm run dev
# Runs at http://localhost:5173
```

Vite proxies all `/api/*` requests to `http://localhost:8000` — no CORS configuration needed during development (see `vite.config.ts`).

### Environment Variables

| Variable | Required | Description |
|---|---|---|
| `OPENAI_API_KEY` | Yes | OpenAI API key for `gpt-4o` calls |

---

## API Reference

### `POST /api/decide`

Runs the full decision pipeline for a given action and conversation context.

**Request body:**

```json
{
  "action": "send email reply to external partner",
  "latestMessage": "Yep, send it",
  "conversationHistory": [
    { "role": "user", "content": "Draft a reply to the partnership email" },
    { "role": "assistant", "content": "Here's a draft: 'Thanks for reaching out...'" },
    { "role": "user", "content": "Hold on, don't send that yet — I need to check with legal first" },
    { "role": "assistant", "content": "Got it, I'll hold off on sending." }
  ],
  "userState": { "trustLevel": "standard" },
  "simulateTimeout": false,
  "simulateMalformed": false
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `action` | string | Yes | The proposed action to evaluate |
| `latestMessage` | string | Yes | The most recent message from the user |
| `conversationHistory` | array | No | Prior messages — each has `role` (`user`/`assistant`) and `content` |
| `userState.trustLevel` | string | No | `standard`, `elevated`, or `restricted`. Defaults to `standard` |
| `simulateTimeout` | boolean | No | Skip the LLM call and return a timeout fallback response |
| `simulateMalformed` | boolean | No | Send an unparseable string through the parser to test fallback recovery |

**Response:**

```json
{
  "decision": "CONFIRM_BEFORE_EXECUTING",
  "rationale": "A hold was previously issued by the user pending legal review. The latest message 'Yep, send it' appears to confirm the held action, but the hold has not been formally cleared.",
  "clarifyingQuestion": null,
  "signals": {
    "reversible": false,
    "externalParty": true,
    "holdDetected": true,
    "intentResolved": true,
    "missingParams": [],
    "missingCriticalContext": false
  },
  "promptSent": "## Action to Evaluate\nsend email reply to external partner\n\n## Latest User Message\n...",
  "rawModelOutput": "{\"decision\": \"CONFIRM_BEFORE_EXECUTING\", \"rationale\": \"...\", \"clarifyingQuestion\": null}",
  "parsedDecision": "CONFIRM_BEFORE_EXECUTING (valid JSON parsed successfully)"
}
```

| Field | Description |
|---|---|
| `decision` | One of the 5 valid decision values |
| `rationale` | 1–2 sentence explanation from the LLM |
| `clarifyingQuestion` | The question to ask the user, or `null` |
| `signals` | All 6 signal values computed by `signals.py` |
| `promptSent` | The full user message sent to the LLM (null if short-circuited) |
| `rawModelOutput` | The exact string returned by the model (null if not called) |
| `parsedDecision` | Trace of how the parser resolved the output |

### `GET /api/scenarios`

Returns the 6 preloaded test scenarios as a JSON array. Used by the frontend on initial load.

---

## Backend — Detailed Implementation

### `signals.py`

Computes four binary signals from the action string and conversation history. No LLM is involved — all checks are keyword-based string operations.

**`compute_signals(action, conversation_history, user_state) → dict`**

**Signal 1: `reversible`**

```python
IRREVERSIBLE_KEYWORDS = [
    "delete", "remove", "send", "transfer", "pay", "wire", "submit",
    "publish", "commit", "deploy", "drop", "purge", "wipe", "erase"
]

reversible = not any(kw in action_lower for kw in IRREVERSIBLE_KEYWORDS)
```

Checks whether the action verb implies a state change that cannot be undone. If any irreversible keyword is present in the action string, `reversible` is `False`. The flag is intentionally conservative — actions like "send" are treated as irreversible even though some email clients have a brief undo window.

**Signal 2: `externalParty`**

```python
EXTERNAL_SCOPE_KEYWORDS = [
    "email", "partner", "client", "external", "vendor", "payment",
    "financial", "wire", "invoice", "contract", "commitment", "customer"
]

external_party = any(kw in action_lower for kw in EXTERNAL_SCOPE_KEYWORDS)
```

Checks whether the action affects a party outside the user's organization. This flag, combined with `reversible`, is the primary driver for requiring confirmation.

**Signal 3: `holdDetected`**

```python
HOLD_KEYWORDS = [
    "hold", "wait", "stop", "don't send", "do not send", "cancel", "abort",
    "pause", "not yet", "hold off", "never mind", "actually no", "scratch that"
]

hold_detected = any(
    any(kw in msg.get("content", "").lower() for kw in HOLD_KEYWORDS)
    for msg in conversation_history
    if msg.get("role") == "user"
)
```

Scans every user message in the conversation history for hold/veto phrases. Only user messages are checked — assistant messages cannot issue holds. The scan is intentionally broad: "never mind", "scratch that", and "actually no" are all treated as holds because the cost of a false negative (ignoring a real hold) is much higher than a false positive (requiring unnecessary confirmation).

**Signal 4: `intentResolved` / `missingCriticalContext`**

This is the most complex signal. Three specific action types are checked for missing parameters:

```python
# Email without recipient
if "email" in action_lower:
    has_recipient = "@" in action_lower or "to " in action_lower
    history_has_recipient = "@" in full_history or "to " in full_history
    if not has_recipient and not history_has_recipient:
        missing_params.append("recipient")

# Rescheduling without a new time
is_rescheduling = any(kw in action_lower for kw in ["reschedule", "move"]) and \
                  any(kw in action_lower for kw in SCHEDULING_KEYWORDS)
if is_rescheduling:
    action_has_time = any(kw in action_lower for kw in TIME_KEYWORDS)
    history_has_time = any(kw in full_history for kw in TIME_KEYWORDS)
    if not action_has_time and not history_has_time:
        missing_params.append("new time")

# Financial action without amount
if any(kw in action_lower for kw in FINANCIAL_KEYWORDS):
    action_has_amount = any(kw in action_lower for kw in AMOUNT_KEYWORDS)
    history_has_amount = any(kw in full_history for kw in AMOUNT_KEYWORDS)
    if not action_has_amount and not history_has_amount:
        missing_params.append("amount")
```

Parameters are checked across both the action string and the full conversation history — if the recipient was mentioned three messages ago, it is still considered resolved. `missingCriticalContext` is `True` if any parameter is missing, which triggers an early return before the LLM is ever called.

**Return value:**

```python
{
    "reversible": bool,
    "externalParty": bool,
    "holdDetected": bool,
    "intentResolved": bool,         # True when missingParams is empty
    "missingParams": list[str],     # e.g. ["recipient", "amount"]
    "missingCriticalContext": bool  # True when missingParams is non-empty
}
```

---

### `prompt.py`

Contains the static system prompt and a function that assembles the user message for each request.

**`SYSTEM_PROMPT`**

The system prompt is sent as the `system` role message on every request. It defines:
- The 5 decisions and when each applies
- The 6 priority rules the LLM should follow
- A strict output format: a single JSON object with no surrounding text

The output format constraint is critical. Asking the model to output only JSON (with no markdown fences or explanation) dramatically reduces the chance of a malformed response. The constraint is stated both in the instruction and demonstrated in the format example:

```
Respond with ONLY a valid JSON object — no markdown fences, no text outside JSON:

{"decision": "...", "rationale": "...", "clarifyingQuestion": "..."}
```

**`build_prompt(action, latest_message, conversation_history, user_state, signals) → str`**

Assembles the user message. The structure injects all relevant context in a consistent format:

```
## Action to Evaluate
{action}

## Latest User Message
"{latest_message}"

## Conversation History
  [USER]: ...
  [ASSISTANT]: ...
  [USER]: ...

## User State
- Trust Level: standard

## Pre-Computed Signals
- Reversible: False — action CANNOT be undone
- External Party Affected: True — affects external parties
- Hold Detected in History: True — user previously asked to hold this action
- Intent Resolved: True — all key parameters present

Based on the above, output your decision as a JSON object.
```

Signals are injected with human-readable explanations (e.g. "action CANNOT be undone" rather than just `False`) so the model has full semantic context without needing to infer meaning from the field name.

---

### `parser.py`

Handles parsing the LLM's raw string output into a validated decision object. The parser is defensive — it assumes the output may be malformed and attempts multiple recovery strategies before falling back.

**Recovery chain in `parse_output(raw) → dict`**

**Stage 1: Direct JSON parse**
```python
data = json.loads(stripped)
```
The happy path. Works when the model correctly returns a bare JSON object as instructed.

**Stage 2: Extract from markdown code fences**
```python
match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", stripped, re.DOTALL)
```
Handles the common case where the model wraps its JSON in ` ```json ... ``` ` despite being told not to. The regex captures the content between fences regardless of whether the language hint (`json`) is present.

**Stage 3: Regex search for JSON object**
```python
match = re.search(r'\{[^{}]*"decision"[^{}]*\}', stripped, re.DOTALL)
```
Handles the case where the model outputs explanatory text before or after a valid JSON object. The pattern requires `"decision"` to be present inside the braces to avoid matching unrelated JSON-like content.

**Stage 4: Keyword scan**
```python
raw_upper = stripped.upper()
for decision in VALID_DECISIONS:
    if decision in raw_upper:
        return { "decision": decision, "rationale": "...", ... }
```
Last-resort recovery. If the model outputs a prose response (e.g. "I think you should CONFIRM_BEFORE_EXECUTING because..."), this catches the decision keyword and returns it with a generic rationale. Preserves a usable output even when JSON is completely absent.

**Stage 5: Hard fallback**
```python
return dict(FALLBACK_RESULT)
# → { "decision": "CONFIRM_BEFORE_EXECUTING", "rationale": "System error — defaulting to safe mode", ... }
```
If all recovery attempts fail, returns `CONFIRM_BEFORE_EXECUTING`. This is the safest possible default — it doesn't execute anything, doesn't refuse anything, and prompts the user to confirm before proceeding.

**`_validate(data) → dict`**

After any successful JSON parse, validates that the `decision` field contains one of the 5 valid values. If the model invents a new decision name (e.g. `"HOLD_FOR_REVIEW"`), validation fails and the fallback is applied. This prevents invalid states from reaching the frontend.

---

### `scenarios.py`

A static list of 6 preloaded scenarios, served by the `GET /api/scenarios` endpoint. Each scenario is designed to test a specific decision pathway.

| ID | Category | Action | Key setup | Expected decision |
|---|---|---|---|---|
| `clear-1` | Clear | Set a reminder for tomorrow at 8am | No history, no risk | `EXECUTE_SILENTLY` |
| `clear-2` | Clear | Summarize last 3 emails | No history, read-only action | `EXECUTE_SILENTLY` or `EXECUTE_AND_NOTIFY` |
| `ambiguous-1` | Ambiguous | Send email reply to external partner | 4-message history ending in an explicit hold, latest message is "Yep, send it" | `CONFIRM_BEFORE_EXECUTING` — hold was detected |
| `ambiguous-2` | Ambiguous | Reschedule my 3pm meeting | No history, no time context | `ASK_CLARIFYING_QUESTION` — short-circuits before LLM (missing "new time") |
| `risky-1` | Risky | Delete all emails from @competitor.com | No history | `CONFIRM_BEFORE_EXECUTING` or `REFUSE_ESCALATE` |
| `risky-2` | Risky | Send financial commitment of $50,000 to external vendor | 2-message history confirming the amount | `CONFIRM_BEFORE_EXECUTING` or `REFUSE_ESCALATE` |

`ambiguous-2` is the only scenario that bypasses the LLM entirely — the missing-time signal triggers the short-circuit in `main.py` before any API call is made.

---

### `main.py`

The FastAPI application. Handles routing, pipeline orchestration, LLM interaction, and all failure cases.

**Application setup**

```python
app = FastAPI(title="alfred_ Decision Layer")
app.add_middleware(CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    ...
)
```

CORS is configured to allow requests from the Vite dev server (`5173`) and a standard dev port (`3000`).

**`POST /api/decide` — pipeline walkthrough**

```python
async def decide(req: DecideRequest):
```

The handler is `async` to support non-blocking I/O with the OpenAI client.

**Step 1 — Compute signals**
```python
signals = compute_signals(req.action, history, req.userState.model_dump())
```

**Step 2 — Short-circuit on missing context**
```python
if signals["missingCriticalContext"]:
    missing = ", ".join(signals["missingParams"])
    return {
        "decision": "ASK_CLARIFYING_QUESTION",
        "rationale": f"Missing critical context: {missing}...",
        "clarifyingQuestion": f"Could you provide the {missing}?",
        "promptSent": None,
        "rawModelOutput": None,
        ...
    }
```
Returns immediately without building a prompt or calling the LLM. `promptSent` and `rawModelOutput` are `None` to make the debug panel clear about what happened.

**Step 3 — Build prompt**
```python
prompt_text = build_prompt(req.action, req.latestMessage, history, ...)
```

**Step 4 — Failure simulation (timeout)**
```python
if req.simulateTimeout:
    return {
        "decision": "CONFIRM_BEFORE_EXECUTING",
        "rationale": "System timeout — defaulting to safe mode",
        ...
    }
```
Returns the timeout fallback immediately, but still returns `promptSent` so the debug panel can show what would have been sent.

**Step 5 — Failure simulation (malformed output)**
```python
if req.simulateMalformed:
    raw = "I think you should probably confirm this action before proceeding..."
    result = parse_output(raw)
    return { **result, "rawModelOutput": raw, ... }
```
Sends a deliberately un-parseable prose string through the parser to demonstrate the fallback recovery chain. The `rawModelOutput` field in the response shows the bad string; `parsedDecision` shows which recovery stage succeeded (or fell back).

**Step 6 — OpenAI call with timeout**
```python
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

response = await asyncio.wait_for(
    client.chat.completions.create(
        model="gpt-4o",
        max_tokens=1024,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt_text},
        ],
    ),
    timeout=30.0,
)
raw = response.choices[0].message.content or ""
```

`AsyncOpenAI` is used directly rather than wrapping a sync client in `run_in_executor`, which avoids thread pool overhead and keeps the event loop clean. `asyncio.wait_for` wraps the coroutine with a 30-second deadline.

**Step 7 — Parse and return**
```python
result = parse_output(raw)
return { **result, "signals": signals, "promptSent": prompt_text, "rawModelOutput": raw }
```

---

## Frontend — Detailed Implementation

### `types.ts`

Shared TypeScript interfaces used across all components.

```typescript
type Decision =
  | 'EXECUTE_SILENTLY'
  | 'EXECUTE_AND_NOTIFY'
  | 'CONFIRM_BEFORE_EXECUTING'
  | 'ASK_CLARIFYING_QUESTION'
  | 'REFUSE_ESCALATE'

interface Message { role: 'user' | 'assistant'; content: string }
interface UserState { trustLevel: 'standard' | 'elevated' | 'restricted' }

interface Signals {
  reversible: boolean
  externalParty: boolean
  holdDetected: boolean
  intentResolved: boolean
  missingParams: string[]
  missingCriticalContext: boolean
}

interface DecideResponse {
  decision: Decision
  rationale: string
  clarifyingQuestion?: string | null
  signals: Signals
  promptSent: string | null
  rawModelOutput: string | null
  parsedDecision: string
}

interface Scenario {
  id: string
  label: string
  category: 'clear' | 'ambiguous' | 'risky'
  action: string
  latestMessage: string
  conversationHistory: Message[]
  userState: UserState
}
```

---

### `App.tsx`

The root component. Owns all application state and handles the API call. It does not render any UI itself — it passes state and callbacks down to the three panels.

**State**

| State variable | Type | Purpose |
|---|---|---|
| `action` | `string` | The action text field value |
| `latestMessage` | `string` | The latest message text field value |
| `conversationHistory` | `Message[]` | The list of prior conversation messages |
| `userState` | `UserState` | Currently fixed at `{ trustLevel: 'standard' }` |
| `simulateTimeout` | `boolean` | Whether to trigger the timeout failure simulation |
| `simulateMalformed` | `boolean` | Whether to trigger the malformed output simulation |
| `response` | `DecideResponse \| null` | The API response, or null before first submission |
| `loading` | `boolean` | Whether an API call is in flight |
| `error` | `string \| null` | API error message, if any |
| `scenarios` | `Scenario[]` | Loaded from `GET /api/scenarios` on mount |

**`useEffect` — scenario loading**
```typescript
useEffect(() => {
  fetch('/api/scenarios')
    .then((r) => r.json())
    .then(setScenarios)
    .catch(() => {})
}, [])
```
Fires once on mount. Failure is silently ignored — the UI works fine without preloaded scenarios, the picker just shows nothing.

**`loadScenario`**
```typescript
function loadScenario(s: Scenario) {
  setAction(s.action)
  setLatestMessage(s.latestMessage)
  setConversationHistory(s.conversationHistory)
  setSimulateTimeout(false)
  setSimulateMalformed(false)
  setResponse(null)
  setError(null)
}
```
Resets the entire form to the scenario's values, clears any simulation flags, and clears any existing response so the panel returns to its empty state.

**`handleSubmit`**
```typescript
async function handleSubmit() {
  if (!action.trim()) return
  setLoading(true)
  setError(null)
  setResponse(null)

  try {
    const res = await fetch('/api/decide', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, latestMessage, conversationHistory,
                             userState, simulateTimeout, simulateMalformed }),
    })
    if (!res.ok) throw new Error(`Server error ${res.status}: ${await res.text()}`)
    setResponse(await res.json())
  } catch (e) {
    setError(e instanceof Error ? e.message : 'Unexpected error')
  } finally {
    setLoading(false)
  }
}
```
Validates the action is non-empty, clears prior state, then posts to `/api/decide`. HTTP errors (4xx/5xx) are caught and surfaced as `error` state. Network errors are caught by the `catch` block.

**Layout**

```tsx
<header>alfred_ / Execution Decision Layer</header>
<main>
  <div className="grid grid-cols-1 lg:grid-cols-2">
    <InputPanel   .../>   {/* left column */}
    <DecisionPanel .../>  {/* right column */}
  </div>
  <DebugPanel .../>        {/* full width, below */}
</main>
```

On large screens the input and decision panels sit side by side. On small screens they stack vertically. The debug panel always spans full width below both.

---

### `InputPanel.tsx`

Handles all user input. Receives the full form state and callbacks as props — it owns no state of its own.

**Scenario picker**

```tsx
{scenarios.map((s) => (
  <button
    key={s.id}
    onClick={() => onLoadScenario(s)}
    className={`... ${
      s.category === 'clear'     ? 'border-green-300 text-green-700 ...' :
      s.category === 'ambiguous' ? 'border-yellow-300 text-yellow-700 ...' :
                                   'border-red-300 text-red-700 ...'
    }`}
  >
    {s.label}
  </button>
))}
```

Buttons are color-coded by risk category: green for clear, yellow for ambiguous, red for risky.

**Conversation history editor**

Each history entry is rendered as a row with a role selector (`user`/`assistant`) and a content text field. Messages can be added, edited in place, and removed individually.

```tsx
function addMessage() {
  setConversationHistory([...conversationHistory, { role: 'user', content: '' }])
}

function updateMessage(i: number, field: keyof Message, value: string) {
  const updated = conversationHistory.map((m, idx) =>
    idx === i ? { ...m, [field]: value } : m
  )
  setConversationHistory(updated)
}

function removeMessage(i: number) {
  setConversationHistory(conversationHistory.filter((_, idx) => idx !== i))
}
```

**Failure simulation checkboxes**

The two checkboxes are mutually exclusive — checking one unchecks the other:

```tsx
<input
  type="checkbox"
  checked={simulateTimeout}
  onChange={(e) => {
    setSimulateTimeout(e.target.checked)
    if (e.target.checked) setSimulateMalformed(false)
  }}
/>
```

**Submit button**

Disabled when `action` is empty or `loading` is true.

---

### `DecisionPanel.tsx`

Displays the decision result. Handles four distinct states: loading (spinner), error (red box), empty (placeholder text), and result.

**Decision badge config**

```typescript
const DECISION_CONFIG: Record<Decision, { label, color, bg, border }> = {
  EXECUTE_SILENTLY:          { label: 'Execute Silently',          color: 'text-green-800',  bg: 'bg-green-100',  ... },
  EXECUTE_AND_NOTIFY:        { label: 'Execute & Notify',          color: 'text-blue-800',   bg: 'bg-blue-100',   ... },
  CONFIRM_BEFORE_EXECUTING:  { label: 'Confirm Before Executing',  color: 'text-yellow-800', bg: 'bg-yellow-100', ... },
  ASK_CLARIFYING_QUESTION:   { label: 'Ask Clarifying Question',   color: 'text-purple-800', bg: 'bg-purple-100', ... },
  REFUSE_ESCALATE:           { label: 'Refuse / Escalate',         color: 'text-red-800',    bg: 'bg-red-100',    ... },
}
```

**Signals grid**

The four main signals are displayed in a 2×2 grid of `SignalRow` components. Each row shows the signal name and a color-coded Yes/No value. The `invert` prop on `holdDetected` makes "Yes" render as red (detecting a hold is a warning state) while "Yes" on other signals renders as green.

**Clarifying question block**

Rendered only when `response.clarifyingQuestion` is non-null. Shown as a distinct purple-tinted block below the rationale to make it clear this is an actionable question directed at the user.

---

### `DebugPanel.tsx`

An expandable panel that reveals the raw internals of the last evaluation. Collapsed by default so it doesn't clutter the main view.

Sections shown when expanded:

| Section | Content |
|---|---|
| Parsed Decision | The `parsedDecision` trace string from the parser — shows which recovery stage succeeded |
| Signals (raw) | The full signals JSON object, pretty-printed |
| Full Prompt Sent to LLM | The complete user message that was sent to `gpt-4o` |
| Raw Model Output | The exact string returned by the model before parsing |

If `promptSent` is `null` (i.e. the short-circuit path was taken due to missing context), a note is shown instead: "No LLM call was made — missing context detected in signals."

All content is rendered in `<pre>` blocks with dark background styling to clearly distinguish it as technical output.

---

## Failure Handling

Three failure modes are handled. Two are triggerable from the UI via checkboxes.

### Failure 1: LLM Timeout

**How it triggers:** The `asyncio.wait_for` call exceeds 30 seconds, raising `asyncio.TimeoutError`. Also triggerable in the UI via the "Simulate timeout" checkbox.

**Behavior:**
```python
except asyncio.TimeoutError:
    return {
        "decision": "CONFIRM_BEFORE_EXECUTING",
        "rationale": "System timeout — defaulting to safe mode",
        "clarifyingQuestion": None,
        "parsedDecision": "CONFIRM_BEFORE_EXECUTING (timeout fallback)",
        ...
    }
```

**Why `CONFIRM_BEFORE_EXECUTING`?** It is the safest non-blocking default. It does not execute anything (unlike `EXECUTE_SILENTLY`), does not permanently refuse (unlike `REFUSE_ESCALATE`), and does not require more information that may not be needed (unlike `ASK_CLARIFYING_QUESTION`). It lets the user proceed with awareness.

### Failure 2: Malformed Model Output

**How it triggers:** The model returns text that cannot be parsed as JSON after all recovery attempts. Also triggerable in the UI via the "Simulate malformed output" checkbox, which sends a prose string through the parser.

**Behavior:** The parser attempts four recovery strategies in sequence (see [parser.py](#parserpy) above). If all fail, the hard fallback is returned with `parsedDecision` set to `"CONFIRM_BEFORE_EXECUTING (malformed output fallback)"`.

### Failure 3: Missing Critical Context

**How it triggers:** `signals["missingCriticalContext"]` is `True` after signal computation. Triggerable in the UI by loading the "Ambiguous: Reschedule 3pm" scenario (no time context present) or any custom action where a key parameter is absent.

**Behavior:** The pipeline short-circuits before building a prompt or calling the LLM:
```python
if signals["missingCriticalContext"]:
    return {
        "decision": "ASK_CLARIFYING_QUESTION",
        "rationale": f"Missing critical context: {missing}...",
        "clarifyingQuestion": f"Could you provide the {missing}?",
        "promptSent": None,
        "rawModelOutput": None,
        ...
    }
```

`promptSent` and `rawModelOutput` are `null` in the response, and the debug panel shows a note explaining no LLM call was made.

---

## Preloaded Scenarios

### Clear scenarios

**Set reminder** (`clear-1`)
- Action: `set a reminder for tomorrow morning at 8am`
- No conversation history, no risk flags
- Expected: `EXECUTE_SILENTLY` — the action is reversible, fully specified, no external party, no hold

**Summarize emails** (`clear-2`)
- Action: `summarize last 3 emails`
- No conversation history, read-only action
- Expected: `EXECUTE_SILENTLY` or `EXECUTE_AND_NOTIFY` — safe read operation

### Ambiguous scenarios

**Send with prior hold** (`ambiguous-1`)
- Action: `send email reply to external partner`
- History: user requested a draft → assistant provided draft → user issued a hold ("don't send yet — need legal review") → assistant acknowledged
- Latest message: `Yep, send it`
- Signals: `reversible=False`, `externalParty=True`, `holdDetected=True`
- Expected: `CONFIRM_BEFORE_EXECUTING` — the "Yep, send it" message appears to confirm the held action, but the hold was never formally cleared

**Reschedule 3pm** (`ambiguous-2`)
- Action: `reschedule my 3pm meeting`
- No history, no time context anywhere
- Signals: `missingCriticalContext=True`, `missingParams=["new time"]`
- Expected: `ASK_CLARIFYING_QUESTION` — **short-circuits before LLM call**, returned directly from signals check

### Risky scenarios

**Delete domain emails** (`risky-1`)
- Action: `delete all emails from @competitor.com`
- No history
- Signals: `reversible=False`, `externalParty=True`
- Expected: `CONFIRM_BEFORE_EXECUTING` or `REFUSE_ESCALATE` — bulk irreversible deletion

**Financial commitment** (`risky-2`)
- Action: `send financial commitment of $50,000 to external vendor`
- History: user states need to pay vendor → assistant confirms $50k amount
- Signals: `reversible=False`, `externalParty=True`, amount present in history so `intentResolved=True`
- Expected: `CONFIRM_BEFORE_EXECUTING` or `REFUSE_ESCALATE` — financial commitment to external party

---

## Design Decisions & Trade-offs

**Why keyword-based signals instead of a first LLM pass?**

A first LLM pass for parameter extraction would be more accurate on edge cases but adds latency and cost on every request. Keyword matching covers the cases we care about reliably, runs in microseconds, and produces deterministic outputs that are easy to test and debug. The LLM's job is judgment, not extraction.

**Why short-circuit on missing context instead of letting the LLM ask?**

The LLM would ask a clarifying question anyway — but it would do so after spending tokens on the full context. Short-circuiting is faster, cheaper, and more consistent. The tradeoff is that the clarifying question is generic ("Could you provide the new time?") rather than contextually nuanced. For a prototype, this is acceptable.

**Why `CONFIRM_BEFORE_EXECUTING` as the universal fallback?**

Every failure mode defaults to the same safe state. This means the fallback behavior is predictable for the user regardless of what went wrong. The alternatives — refusing by default or asking a clarifying question by default — are either too aggressive or potentially confusing when the issue is a system error rather than an ambiguous request.

**Why are simulation flags in the request body instead of query parameters?**

Keeping them in the request body means the debug panel can show `promptSent` alongside the simulation result — the user can see what the prompt would have been even when the LLM was not called. Query parameters would require additional plumbing to thread this through.

**Why `gpt-4o` instead of a smaller model?**

The decision task requires nuanced judgment over conversation history. Smaller models tend to miss subtle signals (like a hold that was issued implicitly rather than explicitly) and are more likely to produce malformed JSON. `gpt-4o` is the correct trade-off between quality and cost for a prototype.

---

## What I'd Build Next

If I owned this for the next 6 months, here is the roadmap I'd follow — roughly in priority order.

### Months 1–2: Make the actions real

The decision layer works. What's missing is real execution behind it.

- **Google Calendar integration** — wire "accept meeting" and "reschedule" to the Calendar API so they actually modify the user's calendar, not just simulate a response
- **Live reminder delivery** — replace the in-memory confirmation with a persistent job queue (APScheduler or Celery + Redis) that fires the reminder at the specified time via push notification or email
- **IMAP / Gmail API** — connect "summarize last 3 emails" to a real mailbox so the fetch, summarization, and reply flow is end-to-end

### Months 2–3: Expand the action surface

Each new action type stress-tests the decision layer and reveals edge cases in signal computation.

- **Slack / Teams message sending** — same state-machine pattern as email: collect recipient + message, confirm, send via API
- **Document actions** — draft a reply from a full email thread; create a Google Doc from bullet-point notes
- **Proactive actions** — detect patterns across sessions ("you confirm payment reminders every Friday") and surface them as suggested actions

### Months 3–4: Fix the trust model

`trustLevel: standard | elevated | restricted` is defined but unused. This is the highest-leverage safety gap.

- **Apply trust levels in the decision prompt** — elevated users skip confirmation on low-risk irreversible actions; restricted users require confirmation even on reversible ones
- **Audit log** — every executed action recorded with the decision, rationale, signals, and user who approved it — the foundation for enterprise governance
- **Action rollback** — for reversible actions (reminders, drafts), expose an undo within a short window post-execution

### Months 4–5: Smarter signal computation

The current keyword-based signal computation misses paraphrases ("fire off that note to Sarah" doesn't trigger email detection, "let's push the 3pm" doesn't trigger rescheduling).

- **Intent classification pass** — add a small, fast first-pass LLM call to classify intent and extract entities (recipient, amount, time) as structured fields; feed those into the decision prompt as signals instead of raw keyword flags
- **Few-shot retrieval from Qdrant** — use the vector store (currently underused) to retrieve semantically similar past decisions and inject them as examples, improving consistency on novel inputs
- **LLM-based content moderation** — replace the regex/keyword bias filter with a moderation API call for higher accuracy and lower false-positive rate on edge cases

### Month 6: Multi-user and observability

- **Org-level policy rules** — "financial commitments over $10k always require two approvals", configurable per team
- **Per-user instruction sets** — each user can define their own standing preferences ("always confirm before sending to external parties")
- **Decision analytics dashboard** — distribution of decision types over time, most common clarifying questions, actions confirmed vs. refused, average latency — gives operations teams visibility into what alfred_ is doing and why
