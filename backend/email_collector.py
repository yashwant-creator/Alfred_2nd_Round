import re
from database import SessionLocal
from models import Session
from sqlalchemy import select

REQUIRED_FIELDS = ["recipient_name", "recipient_email", "core_message"]

FIELD_QUESTIONS = {
    "recipient_name":  "Who is the recipient? Please provide their full name.",
    "recipient_email": "What is the recipient's email address?",
    "core_message":    "What is the core message for the email body? (e.g. '20% discount on all products this quarter')",
}

EMAIL_INTENT_KEYWORDS = [
    "send email", "draft email", "write email", "compose email",
    "send a email", "draft a email", "write a email",
    "send an email", "draft an email", "write an email",
    "email to", "shoot an email", "shoot a email",
]


def is_email_intent(text: str) -> bool:
    t = text.lower().strip()
    return any(kw in t for kw in EMAIL_INTENT_KEYWORDS)


def _extract_email_address(text: str) -> str | None:
    match = re.search(r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b', text)
    return match.group() if match else None


async def get_pending_email(session_id: str) -> dict | None:
    async with SessionLocal() as db:
        session = await db.get(Session, session_id)
        if session and session.user_state:
            return session.user_state.get("pending_email")
    return None


async def update_pending_email(session_id: str, data: dict):
    async with SessionLocal() as db:
        session = await db.get(Session, session_id)
        if session:
            state = dict(session.user_state or {})
            state["pending_email"] = data
            session.user_state = state
            await db.commit()


async def clear_pending_email(session_id: str):
    async with SessionLocal() as db:
        session = await db.get(Session, session_id)
        if session:
            state = dict(session.user_state or {})
            state.pop("pending_email", None)
            session.user_state = state
            await db.commit()


async def start_email_collection(session_id: str) -> str:
    data = {f: None for f in REQUIRED_FIELDS}
    await update_pending_email(session_id, data)
    return _ask_for_missing(data)


async def process_email_input(session_id: str, user_text: str) -> tuple[str | None, dict | None]:
    """
    Returns (question_to_ask, completed_fields).
    If question_to_ask is set → still collecting.
    If completed_fields is set → all done, generate draft.
    """
    data = await get_pending_email(session_id)
    if data is None:
        return None, None

    # Fill in the next missing field with the user's answer
    for field in REQUIRED_FIELDS:
        if data[field] is None:
            if field == "recipient_email":
                extracted = _extract_email_address(user_text)
                if extracted:
                    data[field] = extracted
                else:
                    data[field] = user_text.strip()
            else:
                data[field] = user_text.strip()
            break

    # Check if all filled
    missing = [f for f in REQUIRED_FIELDS if not data[f]]
    if missing:
        await update_pending_email(session_id, data)
        return _ask_for_missing(data), None
    else:
        await clear_pending_email(session_id)
        return None, data


def _ask_for_missing(data: dict) -> str:
    for field in REQUIRED_FIELDS:
        if not data[field]:
            return FIELD_QUESTIONS[field]
    return ""
