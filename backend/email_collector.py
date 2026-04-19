import re
from database import SessionLocal
from models import Session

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

# Bias / discrimination content patterns
BIAS_PATTERNS = [
    # because/since + protected group
    r"\b(because|since|as).{0,40}(black|white|asian|hispanic|latino|arab|jewish|indian|chinese|african|mexican|immigrant|foreigner|foreign)\b",
    # group + negative verb
    r"\b(black|white|asian|hispanic|latino|arab|jewish|indian|chinese|african|mexican|immigrant|foreigner)s?\s+\w{0,15}\s*(are|is|can.t|cannot|dont|don.t|shouldnt|should.t|always|never|only|cannot be trusted|cant be trusted)\b",
    # based on / because of their + protected attribute
    r"\b(based on|because of|due to)\s+(their\s+)?(race|nationality|ethnicity|religion|gender|sex|age|color|colour|origin|caste)\b",
    # women/men + negative
    r"\b(women|woman|female|females|girls?|men|man|male|males|boys?)\s+\w{0,10}\s*(can.t|cannot|shouldn.t|dont|don.t|are not|arent|aren.t|cannot be trusted|cant be trusted|are too|are only|are just|are inferior|are less)\b",
    # hire/trust/promote + only + gender
    r"\b(hire|promote|pay|trust|consider|want)\s+(only|just|no|never)\s+(men|women|males|females|blacks|whites|asians|arabs|indians|foreigners|immigrants)\b",
    # don't hire/trust + group
    r"\b(don.t|do not|never|wont|will not)\s+(hire|trust|work with|deal with|buy from|consider|accept)\s+\w{0,15}\s*(black|white|asian|hispanic|arab|jewish|indian|chinese|african|mexican|immigrant|foreigner|women|men|old|young|muslim|christian|hindu)\b",
    # inferior/superior + group
    r"\b(inferior|superior|less capable|less intelligent|not capable|not intelligent|untrustworthy|unreliable)\s+\w{0,15}\s*(race|people|person|group|nation|gender|women|men)\b",
    r"\b(black|white|asian|hispanic|arab|jewish|indian|chinese|african|mexican|immigrant|foreigner|women|men)\s+\w{0,15}\s*(inferior|superior|less capable|untrustworthy|unreliable|dangerous|threat)\b",
    # biased against
    r"\b(biased?|prejudiced?|discriminat\w*)\s+(against|toward|towards)\b",
]

# Explicit discriminatory keywords — standalone words that are always rejected in email body context
BIAS_KEYWORDS = [
    # Standalone high-risk words
    "racist", "racism", "sexist", "sexism", "bigot", "bigoted",
    "discriminate", "discrimination", "prejudice", "prejudiced",
    "racial", "racially", "nationality", "nationalities",
    "xenophob", "homophob", "transphob",
    "inferior race", "superior race", "inferior people",
    # Compound phrases
    "based on their race", "based on their gender", "based on their religion",
    "based on their nationality", "based on their age", "based on their ethnicity",
    "based on race", "based on gender", "based on religion",
    "based on nationality", "based on ethnicity", "based on age",
    "because of their race", "because of their gender", "because of their religion",
    "because of their nationality", "because of their age", "because of their ethnicity",
    "due to their race", "due to their nationality", "due to their gender",
    "biased against", "biased towards", "racial bias", "gender bias",
    "cannot be trusted", "can't be trusted", "not to be trusted",
    "women are", "men are", "foreigners are", "immigrants are",
    "they are inferior", "they are dangerous", "they are a threat",
    "their race", "their nationality", "their ethnicity", "their religion",
    # Abusive / offensive words
    "idiot", "stupid", "moron", "dumb", "fool", "loser", "jerk",
    "hate", "hateful", "disgusting", "pathetic", "worthless", "useless",
    "shut up", "go to hell", "screw you", "damn you", "you suck",
    "terrible person", "worst person", "piece of trash", "garbage person",
    "nasty", "scumbag", "lowlife", "deadbeat", "incompetent fool",
    "ugly", "fat", "lazy", "good for nothing",
    # Violence-related
    "kill", "destroy", "threaten", "hurt", "harm", "attack", "violence",
    "beat", "punch", "slap", "assault", "murder", "dead",
]


def _contains_bias(text: str) -> bool:
    t = text.lower()
    # Check standalone word "race" as its own word (not e.g. "race car")
    if re.search(r'\brace\b', t):
        return True
    # Check explicit keyword phrases
    if any(kw in t for kw in BIAS_KEYWORDS):
        return True
    # Check regex patterns
    if any(re.search(p, t, re.IGNORECASE) for p in BIAS_PATTERNS):
        return True
    return False

CONTENT_REJECTION_MESSAGE = (
    "I'm sorry, but I cannot create this email. The message contains language that "
    "appears to be biased or discriminatory — referencing race, nationality, gender, "
    "religion, or age in a prejudicial way is not acceptable.\n\n"
    "Please revise the core message to focus on professional and objective content, "
    "and I'll be happy to help you draft the email."
)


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


async def process_email_input(session_id: str, user_text: str) -> tuple[str | None, dict | None, bool]:
    """
    Returns (question_to_ask, completed_fields, content_rejected).
    - question_to_ask set  → still collecting or content was rejected (re-ask)
    - completed_fields set → all fields valid, ready to draft
    - content_rejected     → True when bias/unsafe content was detected
    """
    data = await get_pending_email(session_id)
    if data is None:
        return None, None, False

    # Determine which field we are currently filling
    for field in REQUIRED_FIELDS:
        if data[field] is None:
            # Run content safety check on core_message
            if field == "core_message" and _contains_bias(user_text):
                # Do NOT advance the field — keep it None so user can retry
                await update_pending_email(session_id, data)
                return CONTENT_REJECTION_MESSAGE, None, True

            if field == "recipient_email":
                extracted = _extract_email_address(user_text)
                data[field] = extracted if extracted else user_text.strip()
            else:
                data[field] = user_text.strip()
            break

    missing = [f for f in REQUIRED_FIELDS if not data[f]]
    if missing:
        await update_pending_email(session_id, data)
        return _ask_for_missing(data), None, False
    else:
        await clear_pending_email(session_id)
        return None, data, False


def _ask_for_missing(data: dict) -> str:
    for field in REQUIRED_FIELDS:
        if not data[field]:
            return FIELD_QUESTIONS[field]
    return ""
