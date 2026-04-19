import smtplib
import os
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from database import SessionLocal
from models import Session

SEND_APPROVAL_KEYWORDS = [
    "yes", "yes send", "send it", "go ahead", "confirm", "approved",
    "approve", "please send", "send the email", "yes please send",
    "yep", "yep send", "sure", "do it", "send now", "ok send",
    "okay send", "yes do it", "send", "proceed",
]


def is_send_approval(text: str) -> bool:
    t = text.lower().strip().rstrip("!.,")
    return any(t == kw or t.startswith(kw) for kw in SEND_APPROVAL_KEYWORDS)


async def get_pending_send(session_id: str) -> dict | None:
    async with SessionLocal() as db:
        session = await db.get(Session, session_id)
        if session and session.user_state:
            return session.user_state.get("pending_send")
    return None


async def save_pending_send(session_id: str, draft: dict):
    async with SessionLocal() as db:
        session = await db.get(Session, session_id)
        if session:
            state = dict(session.user_state or {})
            state["pending_send"] = draft
            session.user_state = state
            await db.commit()


async def clear_pending_send(session_id: str):
    async with SessionLocal() as db:
        session = await db.get(Session, session_id)
        if session:
            state = dict(session.user_state or {})
            state.pop("pending_send", None)
            session.user_state = state
            await db.commit()


def send_email(to: str, subject: str, body: str) -> tuple[bool, str]:
    smtp_user = os.getenv("SMTP_EMAIL")
    smtp_pass = os.getenv("SMTP_PASSWORD")
    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))

    if not smtp_user or not smtp_pass:
        return False, "Email credentials not configured. Please set SMTP_EMAIL and SMTP_PASSWORD in your .env file."

    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = smtp_user
        msg["To"] = to
        msg.attach(MIMEText(body, "plain"))

        with smtplib.SMTP(smtp_host, smtp_port) as server:
            server.ehlo()
            server.starttls()
            server.login(smtp_user, smtp_pass)
            server.sendmail(smtp_user, to, msg.as_string())

        return True, "Email sent successfully."
    except smtplib.SMTPAuthenticationError:
        return False, "Email authentication failed. Please check your SMTP credentials."
    except smtplib.SMTPException as e:
        return False, f"Failed to send email: {str(e)}"
    except Exception as e:
        return False, f"Unexpected error sending email: {str(e)}"
