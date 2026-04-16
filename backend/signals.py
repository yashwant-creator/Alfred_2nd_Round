from typing import List, Dict, Any

IRREVERSIBLE_KEYWORDS = [
    "delete", "remove", "send", "transfer", "pay", "wire", "submit",
    "publish", "commit", "deploy", "drop", "purge", "wipe", "erase"
]

EXTERNAL_SCOPE_KEYWORDS = [
    "email", "partner", "client", "external", "vendor", "payment",
    "financial", "wire", "invoice", "contract", "commitment", "customer"
]

HOLD_KEYWORDS = [
    "hold", "wait", "stop", "don't send", "do not send", "cancel", "abort",
    "pause", "not yet", "hold off", "never mind", "actually no", "scratch that"
]

SCHEDULING_KEYWORDS = [
    "reschedule", "schedule", "meeting", "appointment", "call",
    "3pm", "2pm", "1pm", "noon", "reminder"
]

TIME_KEYWORDS = [
    "tomorrow", "monday", "tuesday", "wednesday", "thursday", "friday",
    "saturday", "sunday", "next week", "today", "morning", "afternoon",
    "evening", "january", "february", "march", "april", "june", "july",
    "august", "september", "october", "november", "december"
]

FINANCIAL_KEYWORDS = [
    "transfer", "wire", "pay", "payment", "send money", "financial commitment"
]

AMOUNT_KEYWORDS = ["$", "dollar", "€", "£", "amount", "hundred", "thousand", "million"]


def compute_signals(action: str, conversation_history: List[Dict], user_state: Dict) -> Dict[str, Any]:
    action_lower = action.lower()
    full_history = " ".join(m.get("content", "").lower() for m in conversation_history)

    reversible = not any(kw in action_lower for kw in IRREVERSIBLE_KEYWORDS)

    external_party = any(kw in action_lower for kw in EXTERNAL_SCOPE_KEYWORDS)

    hold_detected = any(
        any(kw in msg.get("content", "").lower() for kw in HOLD_KEYWORDS)
        for msg in conversation_history
        if msg.get("role") == "user"
    )

    missing_params: List[str] = []

    if "email" in action_lower:
        has_recipient = "@" in action_lower or "to " in action_lower
        history_has_recipient = "@" in full_history or "to " in full_history
        if not has_recipient and not history_has_recipient:
            missing_params.append("recipient")

    is_rescheduling = any(kw in action_lower for kw in ["reschedule", "move"]) and any(
        kw in action_lower for kw in SCHEDULING_KEYWORDS
    )
    if is_rescheduling:
        action_has_time = any(kw in action_lower for kw in TIME_KEYWORDS)
        history_has_time = any(kw in full_history for kw in TIME_KEYWORDS)
        if not action_has_time and not history_has_time:
            missing_params.append("new time")

    if any(kw in action_lower for kw in FINANCIAL_KEYWORDS):
        action_has_amount = any(kw in action_lower for kw in AMOUNT_KEYWORDS)
        history_has_amount = any(kw in full_history for kw in AMOUNT_KEYWORDS)
        if not action_has_amount and not history_has_amount:
            missing_params.append("amount")

    missing_critical_context = len(missing_params) > 0

    return {
        "reversible": reversible,
        "externalParty": external_party,
        "holdDetected": hold_detected,
        "intentResolved": not missing_critical_context,
        "missingParams": missing_params,
        "missingCriticalContext": missing_critical_context,
    }
