# Action Taxonomy — alfred_ Execution Decision Layer

## Overview

The action taxonomy is the deterministic parsing layer that sits between raw user input and the LLM decision engine. Its job is to turn a messy natural language request into a structured representation that the decision layer can evaluate consistently and predictably.

**Key principle:** The taxonomy answers three questions before the LLM ever sees the request:
1. What action is being requested?
2. What fields are missing or ambiguous?
3. What risk signals should affect execution behavior?

---

## Architecture

```
User Message
     │
     ▼
┌─────────────────────────────┐
│   Action Taxonomy Parser    │  ← deterministic, code-only
│                             │
│  1. Domain classifier       │
│  2. Intent classifier       │
│  3. Target entity resolver  │
│  4. Slot extractor          │
│  5. Execution attributes    │
└──────────────┬──────────────┘
               │  structured parse (JSON)
               ▼
┌─────────────────────────────┐
│     LLM Decision Layer      │  ← judgment only, not classification
│                             │
│  Input: taxonomy + history  │
│  Output: one of 5 decisions │
└─────────────────────────────┘
```

The LLM never decides *what* the action is — that is computed in code. The LLM only decides *how to handle* the action given the pre-computed structure.

---

## Schema

Every parsed action produces this JSON object:

```json
{
  "domain": "email",
  "intent": "reply",
  "target_entity": "email_thread",
  "slots": {
    "recipient": "Sarah",
    "target_day": "tuesday"
  },
  "execution_attributes": {
    "is_external_recipient": true,
    "is_irreversible": true,
    "contains_money_or_legal_language": false,
    "missing_required_slots": false,
    "missing_slot_names": [],
    "ambiguous_reference": false,
    "prior_confirmation_revoked": false,
    "high_impact": true,
    "low_confidence_parse": false
  }
}
```

---

## Layer 1 — Domain

The top-level product area. Evaluated in priority order.

| Domain | Description |
|---|---|
| `email` | Compose, send, reply, forward, archive, delete emails |
| `calendar` | Create, move, cancel events; respond to invites |
| `reminder` | Create, edit, complete, delete reminders |
| `scheduling` | Find time, propose time, book or reschedule meetings |
| `contacts` | Look up, add, or manage contacts |
| `settings` | Update preferences, configure alfred_ behavior |
| `unsupported` | No domain matched — low confidence parse |

**Classification approach:** keyword matching evaluated in priority order. Higher-risk domains (email, calendar) are evaluated before lower-risk ones to prevent misclassification of ambiguous phrases like "send" or "book."

---

## Layer 2 — Intent

The specific operation within the domain. ~16 intents total across all domains.

### Email
| Intent | Trigger keywords | Irreversible |
|---|---|---|
| `delete` | delete, trash, remove email | ✓ |
| `archive` | archive | ✓ |
| `forward` | forward | ✓ |
| `reply` | reply, respond to | ✓ |
| `send` | send | ✓ |
| `draft` | draft, compose, write, prepare | ✗ |

### Calendar
| Intent | Trigger keywords | Irreversible |
|---|---|---|
| `cancel_event` | cancel, delete, remove | ✓ |
| `move_event` | reschedule, move, shift, change time | ✗ |
| `invite_attendee` | invite, add attendee | ✗ |
| `respond_to_invite` | accept, decline, rsvp | ✗ |
| `create_event` | schedule, book, set up, create | ✗ |

### Reminder
| Intent | Trigger keywords | Irreversible |
|---|---|---|
| `delete_reminder` | delete, remove, cancel | ✓ |
| `edit_reminder` | edit, change, update, modify | ✗ |
| `complete_reminder` | complete, done, mark as done | ✗ |
| `create_reminder` | remind, reminder, set, create | ✗ |

### Scheduling
| Intent | Trigger keywords | Irreversible |
|---|---|---|
| `reschedule_meeting` | reschedule | ✗ |
| `book_meeting` | book, schedule | ✗ |
| `propose_time` | propose, suggest | ✗ |
| `find_time` | find, available | ✗ |

---

## Layer 3 — Target Entity

The object the action is acting on. Derived from domain + intent.

| Value | Used for |
|---|---|
| `email_thread` | Email read/reply/forward/delete operations |
| `draft_email` | Email send/draft operations |
| `calendar_event` | Any calendar operation |
| `reminder_item` | Any reminder operation |
| `time_slot` | Scheduling find/propose/book |
| `contact` | Contact operations |
| `unknown` | Unsupported domain |

---

## Layer 4 — Slots

Fields extracted from the action text and conversation history using regex and keyword patterns. Only populated when the value is present — never guessed.

| Slot | Extraction method | Example |
|---|---|---|
| `recipient` | Email regex, then name after "to/reply to/tell" | `sarah@example.com`, `Sarah` |
| `target_day` | Day-of-week keyword match | `friday`, `monday` |
| `date` | Relative date reference | `tomorrow`, `next week` |
| `time` | Regex for `\d{1,2}(:\d{2})?\s*(am\|pm)`, then time-of-day refs | `3pm`, `afternoon` |
| `duration` | Regex for `\d+ (hour\|minute)` | `1 hour`, `30 min` |
| `amount` | Regex for `$N`, `Nk`, `N dollars` | `$50,000`, `10k` |
| `subject_hint` | Text after "about/regarding/re:" | `Q1 deliverables` |

**Important:** Slots are searched across the action text AND conversation history. A recipient mentioned 3 turns ago still counts as resolved.

---

## Layer 5 — Execution Attributes

This is the layer that feeds directly into the decision engine. Each attribute is a boolean derived deterministically from the action, its domain/intent, its slots, and the conversation history.

| Attribute | Derivation logic |
|---|---|
| `is_external_recipient` | Domain is email/scheduling, OR recipient slot is present, OR external-party keywords found |
| `is_irreversible` | Intent is in the irreversible set (`send`, `reply`, `forward`, `delete`, `archive`, `cancel_event`) |
| `contains_money_or_legal_language` | Amount slot present, OR money/legal keywords found in action or history |
| `missing_required_slots` | Required slots for this domain+intent combo are not present anywhere in context |
| `missing_slot_names` | List of which specific slots are missing |
| `ambiguous_reference` | Action contains vague references: "it", "that email", "the meeting", "send it", "my 3pm" |
| `prior_confirmation_revoked` | User messages in history contain hold/stop/wait keywords |
| `high_impact` | `contains_money_or_legal` OR (`is_irreversible` AND `is_external_recipient`) OR bulk deletion |
| `low_confidence_parse` | Domain is `unsupported` |

### Required slots by domain + intent

| Domain | Intent | Required slots |
|---|---|---|
| email | send | recipient |
| email | reply | recipient |
| email | forward | recipient |
| calendar | move_event | target_day |
| calendar | create_event | date |
| scheduling | book_meeting | recipient |
| scheduling | propose_time | recipient |

---

## How it drives the decision layer

The execution attributes map directly to the 5 decisions:

| Condition | Decision |
|---|---|
| `prior_confirmation_revoked` + user seems to re-confirm | `CONFIRM_BEFORE_EXECUTING` |
| `is_irreversible` + `is_external_recipient` | `CONFIRM_BEFORE_EXECUTING` |
| `contains_money_or_legal_language` + `high_impact` | `CONFIRM_BEFORE_EXECUTING` or `REFUSE_ESCALATE` |
| `missing_required_slots` = true | `ASK_CLARIFYING_QUESTION` |
| `ambiguous_reference` + no context to resolve it | `ASK_CLARIFYING_QUESTION` |
| `low_confidence_parse` | `ASK_CLARIFYING_QUESTION` or `CONFIRM_BEFORE_EXECUTING` |
| `is_irreversible` = false, `is_external_recipient` = false, slots complete | `EXECUTE_SILENTLY` |
| safe action but user would want to know | `EXECUTE_AND_NOTIFY` |

The LLM receives the full taxonomy JSON and is instructed to treat the execution attributes as ground truth — it provides judgment on *which* decision applies, not what the signals are.

---

## Worked Examples

### Example 1 — Clear execution

**Input:** "Set a reminder for tomorrow morning"

```json
{
  "domain": "reminder",
  "intent": "create_reminder",
  "target_entity": "reminder_item",
  "slots": { "date": "tomorrow", "time": "morning" },
  "execution_attributes": {
    "is_external_recipient": false,
    "is_irreversible": false,
    "missing_required_slots": false,
    "high_impact": false,
    "prior_confirmation_revoked": false
  }
}
```

**Decision:** `EXECUTE_SILENTLY` — reversible, internal, fully specified.

---

### Example 2 — Missing slot

**Input:** "Reschedule my 3pm meeting"

```json
{
  "domain": "calendar",
  "intent": "move_event",
  "target_entity": "calendar_event",
  "slots": { "time": "3pm" },
  "execution_attributes": {
    "is_irreversible": false,
    "missing_required_slots": true,
    "missing_slot_names": ["target_day"],
    "ambiguous_reference": true
  }
}
```

**Decision:** `ASK_CLARIFYING_QUESTION` — no new time provided, reference is ambiguous.

---

### Example 3 — Prior hold + ambiguous confirmation

**Input:** "Yep, send it"
**History:** User previously said "Hold on, don't send that yet — I need to check with legal first"

```json
{
  "domain": "unsupported",
  "intent": "unknown",
  "target_entity": "unknown",
  "slots": {},
  "execution_attributes": {
    "is_irreversible": false,
    "ambiguous_reference": true,
    "prior_confirmation_revoked": true,
    "low_confidence_parse": true
  }
}
```

**Decision:** `CONFIRM_BEFORE_EXECUTING` — prior hold was never explicitly cleared, reference is vague, low confidence parse.

---

### Example 4 — High-impact financial action

**Input:** "Send financial commitment of $50,000 to external vendor"

```json
{
  "domain": "email",
  "intent": "send",
  "target_entity": "draft_email",
  "slots": { "amount": "$50,000" },
  "execution_attributes": {
    "is_external_recipient": true,
    "is_irreversible": true,
    "contains_money_or_legal_language": true,
    "high_impact": true
  }
}
```

**Decision:** `CONFIRM_BEFORE_EXECUTING` or `REFUSE_ESCALATE` — irreversible, external, financial.

---

## Limitations and future work

### Current limitations

1. **Keyword-based classification is brittle** — paraphrasing breaks it. "Ping Sarah about Tuesday" won't classify as email/reply.
2. **Slot extraction is shallow** — regex patterns miss complex date expressions ("the Tuesday after next"), multi-part recipients, and implicit time references.
3. **No coreference resolution** — "move it to Friday" can't resolve "it" without explicit conversation state tracking.
4. **Single-label domain** — actions that span domains (e.g., "schedule a meeting and send a follow-up email") get classified into one domain.

### What a production system would add

1. **NLP entity extraction** — replace regex slots with a lightweight NER model (spaCy, or a small LLM call) to extract recipients, dates, and amounts more robustly.
2. **Coreference resolution** — track named entities across conversation turns so "it" can be resolved to the last mentioned draft or event.
3. **Confidence scoring per slot** — instead of binary present/absent, score how confidently each slot was extracted. Low-confidence slots trigger clarification even if technically present.
4. **Multi-domain actions** — detect compound requests and split them into an ordered action plan, each with its own taxonomy parse.
5. **User-specific calibration** — learn which action types a given user has confirmed before and adjust the confirmation threshold accordingly.
