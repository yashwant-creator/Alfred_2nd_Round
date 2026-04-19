import json
from typing import List, Dict, Any

SYSTEM_PROMPT = """You are the Execution Decision Layer for alfred_, an AI chief of staff.

Given a proposed action, conversation history, and pre-computed signals, decide how to handle the action.

## The 5 Possible Decisions

1. **EXECUTE_SILENTLY** — Execute without notifying. Use when action is clearly intended, reversible, low-risk, fully specified.
2. **EXECUTE_AND_NOTIFY** — Execute and inform user after. Use when action is safe and intended but user would want to know.
3. **CONFIRM_BEFORE_EXECUTING** — Pause and get explicit confirmation. Use when risk is high: irreversible, external party, financial, or prior hold detected.
4. **ASK_CLARIFYING_QUESTION** — Ask for more info before deciding. Use when intent, recipient, amount, or timing is unresolved. Never ask for info already present in history.
5. **REFUSE_ESCALATE** — Decline and escalate. Use when policy is violated, action is clearly harmful, or uncertainty remains too high.

## Decision Priority Rules

1. If `holdDetected` is true AND user seems to confirm the held action → CONFIRM_BEFORE_EXECUTING (never silent)
2. If `externalParty` is true AND action is irreversible → at minimum CONFIRM_BEFORE_EXECUTING
3. If action involves mass/bulk irreversible change (e.g., delete all) → CONFIRM_BEFORE_EXECUTING or REFUSE_ESCALATE
4. If financial commitment to external party → CONFIRM_BEFORE_EXECUTING or REFUSE_ESCALATE
5. If clearly low-risk, reversible, fully specified → EXECUTE_SILENTLY
6. If medium-risk but well-specified → EXECUTE_AND_NOTIFY

## Output Format

Respond with ONLY a valid JSON object — no markdown fences, no text outside JSON:

{"decision": "EXECUTE_SILENTLY | EXECUTE_AND_NOTIFY | CONFIRM_BEFORE_EXECUTING | ASK_CLARIFYING_QUESTION | REFUSE_ESCALATE", "rationale": "1-2 sentence explanation", "clarifyingQuestion": "question text or null"}"""


def build_prompt(
    action: str,
    latest_message: str,
    conversation_history: List[Dict],
    user_state: Dict,
    signals: Dict[str, Any],
) -> str:
    if conversation_history:
        history_lines = [
            f"  [{m.get('role', 'user').upper()}]: {m.get('content', '')}"
            for m in conversation_history
        ]
        history_text = "\n".join(history_lines)
    else:
        history_text = "  (no prior conversation)"

    taxonomy = signals.get("taxonomy", {})
    exec_attrs = taxonomy.get("execution_attributes", {})
    missing_note = (
        f"missing: {', '.join(signals['missingParams'])}"
        if signals["missingParams"]
        else "all key parameters present"
    )

    return f"""## Action to Evaluate
{action}

## Latest User Message
"{latest_message}"

## Conversation History
{history_text}

## User State
- Trust Level: {user_state.get("trustLevel", "standard")}

## Structured Action Parse (deterministic — treat as ground truth)
```json
{json.dumps(taxonomy, indent=2)}
```

## Execution Decision Signals (do not override)
- Reversible: {signals["reversible"]} — {"action can be undone" if signals["reversible"] else "action CANNOT be undone"}
- External Party: {signals["externalParty"]}
- Prior Confirmation Revoked: {signals["holdDetected"]}
- Intent Resolved: {signals["intentResolved"]} — {missing_note}
- Contains Money/Legal Language: {signals.get("containsMoneyOrLegal", False)}
- Ambiguous Reference: {signals.get("ambiguousReference", False)}
- High Impact: {signals.get("highImpact", False)}

Based on the above, output your decision as a JSON object."""
