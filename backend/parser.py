import json
import re
from typing import Dict, Any

VALID_DECISIONS = {
    "EXECUTE_SILENTLY",
    "EXECUTE_AND_NOTIFY",
    "CONFIRM_BEFORE_EXECUTING",
    "ASK_CLARIFYING_QUESTION",
    "REFUSE_ESCALATE",
}

FALLBACK_RESULT: Dict[str, Any] = {
    "decision": "CONFIRM_BEFORE_EXECUTING",
    "rationale": "System error — defaulting to safe mode",
    "clarifyingQuestion": None,
    "parsedDecision": "CONFIRM_BEFORE_EXECUTING (malformed output fallback)",
}


def parse_output(raw: str) -> Dict[str, Any]:
    stripped = raw.strip()

    try:
        data = json.loads(stripped)
        return _validate(data)
    except json.JSONDecodeError:
        pass

    match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", stripped, re.DOTALL)
    if match:
        try:
            data = json.loads(match.group(1))
            return _validate(data)
        except json.JSONDecodeError:
            pass

    match = re.search(r'\{[^{}]*"decision"[^{}]*\}', stripped, re.DOTALL)
    if match:
        try:
            data = json.loads(match.group(0))
            return _validate(data)
        except json.JSONDecodeError:
            pass

    raw_upper = stripped.upper()
    for decision in VALID_DECISIONS:
        if decision in raw_upper:
            return {
                "decision": decision,
                "rationale": "Decision inferred from model output (malformed JSON repaired)",
                "clarifyingQuestion": None,
                "parsedDecision": f"{decision} (recovered from malformed output)",
            }

    return dict(FALLBACK_RESULT)


def _validate(data: Dict) -> Dict[str, Any]:
    decision = data.get("decision", "")
    if decision not in VALID_DECISIONS:
        result = dict(FALLBACK_RESULT)
        result["parsedDecision"] = f"Invalid decision '{decision}' — fallback applied"
        return result

    return {
        "decision": decision,
        "rationale": data.get("rationale", "No rationale provided"),
        "clarifyingQuestion": data.get("clarifyingQuestion"),
        "parsedDecision": f"{decision} (valid JSON parsed successfully)",
    }
