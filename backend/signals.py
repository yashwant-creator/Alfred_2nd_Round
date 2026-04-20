import re
from typing import List, Dict, Any, Optional


# ── Domain → intent → target_entity mapping ──────────────────────────────────

_DOMAIN_PATTERNS: List[tuple[str, List[str]]] = [
    ("read_only",  ["summarize", "summary", "show me", "list my", "search my", "find my",
                    "check my", "what are my", "how many emails", "look up"]),
    ("email",      ["email", "reply to", "forward", "send to", "send an email", "draft", "inbox", "message to",
                    "send commitment", "send payment", "send invoice", "send contract", "financial commitment"]),
    ("calendar",   ["calendar", "meeting", "appointment", "event", "reschedule", "invite", "book a meeting"]),
    ("reminder",   ["remind", "reminder", "alert me", "notify me", "set a reminder"]),
    ("scheduling", ["find time", "book meeting", "book a call", "propose a time", "available", "free slot", "schedule a call"]),
    ("contacts",   ["contact", "add contact", "save contact", "look up contact"]),
    ("settings",   ["setting", "preference", "configure", "turn on", "turn off", "enable", "disable"]),
]

_INTENT_PATTERNS: Dict[str, List[tuple[str, List[str], str]]] = {
    # (intent_name, trigger_keywords, target_entity)
    "email": [
        ("delete",   ["delete", "trash", "remove email"],       "email_thread"),
        ("archive",  ["archive"],                               "email_thread"),
        ("forward",  ["forward"],                               "email_thread"),
        ("reply",    ["reply", "respond to"],                   "email_thread"),
        ("send",     ["send"],                                  "draft_email"),
        ("draft",    ["draft", "compose", "write", "prepare"],  "draft_email"),
    ],
    "calendar": [
        ("cancel_event",        ["cancel", "delete", "remove"],               "calendar_event"),
        ("move_event",          ["reschedule", "move", "shift", "change time"],"calendar_event"),
        ("invite_attendee",     ["invite", "add attendee", "add someone"],     "calendar_event"),
        ("respond_to_invite",   ["accept", "decline", "rsvp"],                "calendar_event"),
        ("create_event",        ["schedule", "book", "set up", "create"],     "calendar_event"),
    ],
    "reminder": [
        ("delete_reminder",   ["delete", "remove", "cancel"],               "reminder_item"),
        ("edit_reminder",     ["edit", "change", "update", "modify"],       "reminder_item"),
        ("complete_reminder", ["complete", "done", "mark as done"],         "reminder_item"),
        ("create_reminder",   ["remind", "reminder", "set", "create"],      "reminder_item"),
    ],
    "scheduling": [
        ("reschedule_meeting", ["reschedule"],           "calendar_event"),
        ("book_meeting",       ["book", "schedule"],     "time_slot"),
        ("propose_time",       ["propose", "suggest"],   "time_slot"),
        ("find_time",          ["find", "available"],    "time_slot"),
    ],
    "read_only": [
        ("summarize", ["summarize", "summary"],  "email_thread"),
        ("search",    ["search", "find", "look up"], "email_thread"),
        ("list",      ["list", "show"],          "email_thread"),
    ],
}

# Slots required for a decision — if absent, flag missing_required_slots
_REQUIRED_SLOTS: Dict[tuple[str, str], List[str]] = {
    ("email",      "send"):          ["recipient"],
    ("email",      "reply"):         ["recipient"],
    ("email",      "forward"):       ["recipient"],
    ("calendar",   "move_event"):    ["target_day"],
    ("calendar",   "create_event"):  ["date"],
    ("scheduling", "book_meeting"):  ["recipient"],
    ("scheduling", "propose_time"):  ["recipient"],
}

_HOLD_KEYWORDS = [
    "hold", "wait", "stop", "don't send", "do not send", "cancel", "abort",
    "pause", "not yet", "hold off", "never mind", "actually no", "scratch that",
    "let me think", "i'll get back", "check with", "wait until",
]

_EXTERNAL_KEYWORDS = ["external", "partner", "client", "vendor", "customer", "contractor"]

_MONEY_LEGAL_KEYWORDS = [
    "$", "dollar", "€", "£", "payment", "invoice", "contract",
    "legal", "agreement", "commitment", "liability", "terms", "pricing",
]

_AMBIGUOUS_REFS = [
    "it", "that email", "the email", "the meeting", "my meeting",
    "my 3pm", "my 2pm", "my 1pm", "the thing", "the draft", "send it",
    "that one", "this one",
]

_IRREVERSIBLE_INTENTS = {"send", "reply", "forward", "delete", "archive", "cancel_event"}


# ── Classifier ───────────────────────────────────────────────────────────────

def _classify(action: str) -> tuple[str, str, str]:
    """Return (domain, intent, target_entity)."""
    a = action.lower()

    domain = "unsupported"
    for d, keywords in _DOMAIN_PATTERNS:
        if any(kw in a for kw in keywords):
            domain = d
            break

    if domain == "unsupported":
        return "unsupported", "unknown", "unknown"

    intents = _INTENT_PATTERNS.get(domain, [])
    for intent, keywords, target in intents:
        if any(kw in a for kw in keywords):
            return domain, intent, target

    # Default intent per domain
    defaults = {
        "email":      ("send",          "draft_email"),
        "calendar":   ("create_event",  "calendar_event"),
        "reminder":   ("create_reminder","reminder_item"),
        "scheduling": ("find_time",     "time_slot"),
        "contacts":   ("lookup",        "contact"),
        "settings":   ("update",        "settings"),
        "read_only":  ("summarize",     "email_thread"),
    }
    intent, target = defaults.get(domain, ("unknown", "unknown"))
    return domain, intent, target


# ── Slot extractor ───────────────────────────────────────────────────────────

def _extract_slots(action: str, full_history: str) -> Dict[str, Any]:
    combined = action + " " + full_history
    a_lower = action.lower()
    slots: Dict[str, Any] = {}

    # Recipient — email address
    email_match = re.search(r'[\w.+-]+@[\w.-]+\.\w+', combined)
    if email_match:
        slots["recipient"] = email_match.group()

    # Recipient — name after "to", "reply to", "tell"
    if "recipient" not in slots:
        name_match = re.search(r'\b(?:to|reply to|tell|remind)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)', action)
        if name_match:
            slots["recipient"] = name_match.group(1)

    # Date — day of week
    days = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
    for day in days:
        if day in a_lower:
            slots["target_day"] = day
            break

    # Date — relative refs
    for ref in ["tomorrow", "today", "next week", "this week", "next month"]:
        if ref in a_lower:
            slots["date"] = ref
            break

    # Time — explicit (e.g. 3pm, 10:30am)
    time_match = re.search(r'\b(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b', a_lower)
    if time_match:
        slots["time"] = time_match.group(1)
    else:
        for ref in ["morning", "afternoon", "evening", "noon", "midnight", "end of day"]:
            if ref in a_lower:
                slots["time"] = ref
                break

    # Duration
    dur_match = re.search(r'\b(\d+)\s*(hour|hr|minute|min)', a_lower)
    if dur_match:
        slots["duration"] = f"{dur_match.group(1)} {dur_match.group(2)}"

    # Amount / money
    money_match = re.search(r'\$[\d,]+(?:\.\d{2})?|\b\d+[kK]\b|\b\d[\d,]*\s*dollars?', combined, re.IGNORECASE)
    if money_match:
        slots["amount"] = money_match.group()

    # Subject / body intent (naive: text after "about" or "that")
    subject_match = re.search(r'\b(?:about|regarding|re:)\s+(.+?)(?:\.|$)', action, re.IGNORECASE)
    if subject_match:
        slots["subject_hint"] = subject_match.group(1).strip()

    return slots


# ── Execution attributes ──────────────────────────────────────────────────────

def _execution_attributes(
    domain: str,
    intent: str,
    slots: Dict[str, Any],
    action: str,
    conversation_history: List[Dict],
) -> Dict[str, Any]:
    a = action.lower()
    user_history = " ".join(
        m.get("content", "").lower()
        for m in conversation_history
        if m.get("role") == "user"
    )
    combined_history = " ".join(m.get("content", "").lower() for m in conversation_history)

    is_irreversible = intent in _IRREVERSIBLE_INTENTS and domain != "read_only"

    is_external_recipient = (
        domain in ("email", "scheduling")
        and domain != "read_only"
        or bool(slots.get("recipient"))
        or any(kw in a for kw in _EXTERNAL_KEYWORDS)
    )

    contains_money_or_legal = (
        bool(slots.get("amount"))
        or any(kw in a for kw in _MONEY_LEGAL_KEYWORDS)
        or any(kw in combined_history for kw in _MONEY_LEGAL_KEYWORDS)
    )

    required = _REQUIRED_SLOTS.get((domain, intent), [])
    missing_slots = [s for s in required if s not in slots]
    missing_required_slots = bool(missing_slots)

    ambiguous_reference = any(ref in a for ref in _AMBIGUOUS_REFS)

    prior_confirmation_revoked = any(kw in user_history for kw in _HOLD_KEYWORDS)

    high_impact = (
        contains_money_or_legal
        or (is_irreversible and is_external_recipient)
        or ("all" in a and intent in {"delete", "cancel_event", "archive"})
    )

    low_confidence_parse = domain == "unsupported"

    return {
        "is_external_recipient":          is_external_recipient,
        "is_irreversible":                is_irreversible,
        "contains_money_or_legal_language": contains_money_or_legal,
        "missing_required_slots":         missing_required_slots,
        "missing_slot_names":             missing_slots,
        "ambiguous_reference":            ambiguous_reference,
        "prior_confirmation_revoked":     prior_confirmation_revoked,
        "high_impact":                    high_impact,
        "low_confidence_parse":           low_confidence_parse,
    }


# ── Public API ────────────────────────────────────────────────────────────────

def compute_signals(action: str, conversation_history: List[Dict], user_state: Dict) -> Dict[str, Any]:
    domain, intent, target_entity = _classify(action)
    full_history = " ".join(m.get("content", "") for m in conversation_history)
    slots = _extract_slots(action, full_history)
    exec_attrs = _execution_attributes(domain, intent, slots, action, conversation_history)

    taxonomy = {
        "domain":        domain,
        "intent":        intent,
        "target_entity": target_entity,
        "slots":         slots,
        "execution_attributes": exec_attrs,
    }

    # Flat signals — derived from taxonomy for backward compat and prompt injection
    return {
        "taxonomy":               taxonomy,
        "reversible":             not exec_attrs["is_irreversible"],
        "externalParty":          exec_attrs["is_external_recipient"],
        "holdDetected":           exec_attrs["prior_confirmation_revoked"],
        "intentResolved":         not exec_attrs["missing_required_slots"],
        "missingParams":          exec_attrs["missing_slot_names"],
        "missingCriticalContext": exec_attrs["missing_required_slots"],
        "containsMoneyOrLegal":   exec_attrs["contains_money_or_legal_language"],
        "ambiguousReference":     exec_attrs["ambiguous_reference"],
        "highImpact":             exec_attrs["high_impact"],
        "lowConfidenceParse":     exec_attrs["low_confidence_parse"],
    }
