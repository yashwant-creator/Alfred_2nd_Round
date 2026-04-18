from database import SessionLocal
from models import Session

REQUIRED_FIELDS = ["reminder_message", "reminder_datetime"]

FIELD_QUESTIONS = {
    "reminder_message":  "What would you like to be reminded about?",
    "reminder_datetime": "When should I remind you? Please provide the date and time (e.g. 19 Apr 2026 at 3:00 PM).",
}

REMINDER_INTENT_KEYWORDS = [
    "set a reminder", "set reminder", "remind me", "set an alarm",
    "add a reminder", "create a reminder", "schedule a reminder",
    "remind me to", "remind me about", "can you remind",
]


def is_reminder_intent(text: str) -> bool:
    t = text.lower().strip()
    return any(kw in t for kw in REMINDER_INTENT_KEYWORDS)


async def get_pending_reminder(session_id: str) -> dict | None:
    async with SessionLocal() as db:
        session = await db.get(Session, session_id)
        if session and session.user_state:
            return session.user_state.get("pending_reminder")
    return None


async def update_pending_reminder(session_id: str, data: dict):
    async with SessionLocal() as db:
        session = await db.get(Session, session_id)
        if session:
            state = dict(session.user_state or {})
            state["pending_reminder"] = data
            session.user_state = state
            await db.commit()


async def clear_pending_reminder(session_id: str):
    async with SessionLocal() as db:
        session = await db.get(Session, session_id)
        if session:
            state = dict(session.user_state or {})
            state.pop("pending_reminder", None)
            session.user_state = state
            await db.commit()


async def start_reminder_collection(session_id: str) -> str:
    data = {f: None for f in REQUIRED_FIELDS}
    await update_pending_reminder(session_id, data)
    return _ask_for_missing(data)


async def process_reminder_input(session_id: str, user_text: str) -> tuple[str | None, dict | None]:
    """
    Returns (question_to_ask, completed_fields).
    If question_to_ask is set → still collecting.
    If completed_fields is set → all done, show confirmation.
    """
    data = await get_pending_reminder(session_id)
    if data is None:
        return None, None

    for field in REQUIRED_FIELDS:
        if data[field] is None:
            data[field] = user_text.strip()
            break

    missing = [f for f in REQUIRED_FIELDS if not data[f]]
    if missing:
        await update_pending_reminder(session_id, data)
        return _ask_for_missing(data), None
    else:
        await clear_pending_reminder(session_id)
        return None, data


def _ask_for_missing(data: dict) -> str:
    for field in REQUIRED_FIELDS:
        if not data[field]:
            return FIELD_QUESTIONS[field]
    return ""


def build_confirmation(data: dict) -> str:
    return (
        f"Your reminder has been set!\n\n"
        f"Reminder: {data['reminder_message']}\n"
        f"Date & Time: {data['reminder_datetime']}\n\n"
        f"I'll make sure to remind you on time."
    )
