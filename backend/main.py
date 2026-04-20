import asyncio
import os
import uuid
import json
from contextlib import asynccontextmanager
from pathlib import Path
from typing import List, Optional

from openai import AsyncOpenAI
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy import select

from database import engine, SessionLocal, Base
from models import Session, ChatMessage, Instruction
from vector_store import ensure_collection, upsert_message, search_similar
from parser import parse_output
from prompt import SYSTEM_PROMPT, build_prompt
from scenarios import SCENARIOS
from signals import compute_signals
from email_collector import is_email_intent, get_pending_email, start_email_collection, process_email_input, _contains_bias, CONTENT_REJECTION_MESSAGE
from email_sender import is_send_approval, get_pending_send, save_pending_send, clear_pending_send, send_email
from reminder_collector import (
    is_reminder_intent, get_pending_reminder,
    start_reminder_collection, process_reminder_input, build_confirmation
)

load_dotenv()

GREETINGS = {
    "hi", "hello", "hey", "hiya", "howdy", "sup", "whats up", "what's up",
    "how are you", "how are you doing", "good morning", "good afternoon",
    "good evening", "good day", "yo", "greetings", "hi there", "hey there",
    "hello there", "how's it going", "hows it going",
}

GREETING_RESPONSES = [
    "Hello! Great to have you here. What can I help you with today?",
    "Hi there! I'm Alfred, your personal assistant. What would you like to do?",
    "Hey! Good to see you. How can I assist you today?",
    "Hello! I'm ready to help. What's on your mind?",
]

import random

def _is_greeting(text: str) -> bool:
    cleaned = text.lower().strip().rstrip("!?.,")
    return cleaned in GREETINGS


CONVERSATIONAL_PREFIXES = (
    "what", "who", "how", "why", "when", "where", "which",
    "tell me", "explain", "describe", "can you", "could you",
    "do you", "are you", "is there", "what's", "whats",
    "what is", "what are", "what can", "what do",
)

def _is_conversational(text: str) -> bool:
    t = text.lower().strip()
    return t.endswith("?") or any(t.startswith(p) for p in CONVERSATIONAL_PREFIXES)


async def _conversational_reply(user_text: str, session_id: str, recent_history: list[dict]) -> tuple[str, str, str]:
    """Returns (reply, system_prompt_used, raw_output)"""
    instructions = await _load_active_instructions()
    history_lines = "\n".join(f"[{m['role'].upper()}]: {m['content']}" for m in recent_history[-6:])
    system = f"""You are alfred_, a professional personal assistant.{instructions}

Answer the user's question clearly and helpfully based on your role and the conversation history below.
Recent conversation:
{history_lines or '(none)'}"""
    client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))
    try:
        response = await asyncio.wait_for(
            client.chat.completions.create(
                model="gpt-4o-mini",
                max_tokens=512,
                messages=[
                    {"role": "system", "content": system},
                    {"role": "user", "content": user_text},
                ],
            ),
            timeout=10.0,
        )
        raw = response.choices[0].message.content or "I'm here to help. Could you rephrase your question?"
        return raw, system, raw
    except asyncio.TimeoutError:
        msg = "I'm having trouble responding right now. Please try again."
        return msg, system, ""


async def _load_active_instructions() -> str:
    async with SessionLocal() as db:
        result = await db.execute(
            select(Instruction).where(Instruction.active == True).order_by(Instruction.created_at)
        )
        instructions = result.scalars().all()
        if not instructions:
            return ""
        lines = "\n".join(f"- {i.content}" for i in instructions)
        return f"\n\n## Permanent Instructions\nAlways follow these instructions in every response:\n{lines}"


async def _load_recent_history(session_id: str, limit: int = 10) -> list[dict]:
    async with SessionLocal() as db:
        result = await db.execute(
            select(ChatMessage)
            .where(ChatMessage.session_id == session_id)
            .order_by(ChatMessage.created_at.desc())
            .limit(limit)
        )
        messages = result.scalars().all()
        return [{"role": m.role, "content": m.content} for m in reversed(messages)]


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await ensure_collection()
    yield


app = FastAPI(title="alfred_ Decision Layer", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class Message(BaseModel):
    role: str
    content: str


class UserState(BaseModel):
    trustLevel: str = "standard"


class DecideRequest(BaseModel):
    action: str
    latestMessage: str
    conversationHistory: List[Message] = []
    userState: UserState = UserState()
    simulateTimeout: bool = False
    simulateMalformed: bool = False
    sessionId: Optional[str] = None


@app.get("/api/scenarios")
def get_scenarios():
    return SCENARIOS


# ── Instructions CRUD ──────────────────────────────────────────

class InstructionCreate(BaseModel):
    content: str

class InstructionUpdate(BaseModel):
    active: bool

@app.get("/api/instructions")
async def list_instructions():
    async with SessionLocal() as db:
        result = await db.execute(select(Instruction).order_by(Instruction.created_at))
        items = result.scalars().all()
        return [{"id": i.id, "content": i.content, "active": i.active, "createdAt": i.created_at.isoformat()} for i in items]

@app.post("/api/instructions")
async def create_instruction(body: InstructionCreate):
    async with SessionLocal() as db:
        item = Instruction(content=body.content.strip())
        db.add(item)
        await db.commit()
        await db.refresh(item)
        return {"id": item.id, "content": item.content, "active": item.active, "createdAt": item.created_at.isoformat()}

@app.patch("/api/instructions/{instruction_id}")
async def toggle_instruction(instruction_id: int, body: InstructionUpdate):
    async with SessionLocal() as db:
        item = await db.get(Instruction, instruction_id)
        if not item:
            raise HTTPException(status_code=404, detail="Instruction not found")
        item.active = body.active
        await db.commit()
        return {"id": item.id, "active": item.active}

@app.delete("/api/instructions/{instruction_id}")
async def delete_instruction(instruction_id: int):
    async with SessionLocal() as db:
        item = await db.get(Instruction, instruction_id)
        if not item:
            raise HTTPException(status_code=404, detail="Instruction not found")
        await db.delete(item)
        await db.commit()
        return {"deleted": instruction_id}


@app.get("/api/sessions")
async def list_sessions():
    async with SessionLocal() as db:
        result = await db.execute(
            select(Session).order_by(Session.created_at.desc()).limit(50)
        )
        sessions = result.scalars().all()
        return [
            {"id": s.id, "createdAt": s.created_at.isoformat(), "userState": s.user_state}
            for s in sessions
        ]


@app.get("/api/sessions/{session_id}/history")
async def get_session_history(session_id: str):
    async with SessionLocal() as db:
        session = await db.get(Session, session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        result = await db.execute(
            select(ChatMessage)
            .where(ChatMessage.session_id == session_id)
            .order_by(ChatMessage.created_at)
        )
        messages = result.scalars().all()
        return {
            "sessionId": session_id,
            "createdAt": session.created_at.isoformat(),
            "messages": [{"role": m.role, "content": m.content} for m in messages],
        }


def _user_message(decision: str, rationale: str, clarifying_question: str | None) -> str:
    if clarifying_question:
        return clarifying_question
    friendly = {
        "EXECUTE_SILENTLY": "Got it! I'll take care of that right away.",
        "EXECUTE_AND_NOTIFY": "Understood! I'll handle that and keep you informed.",
        "CONFIRM_BEFORE_EXECUTING": "I need your confirmation before I proceed. Please confirm when ready.",
        "ASK_CLARIFYING_QUESTION": "Could you provide more details so I can help you better?",
        "REFUSE_ESCALATE": "I'm sorry, I'm not able to proceed with that action. It may need to be reviewed.",
    }
    return friendly.get(decision, rationale)


@app.post("/api/decide")
async def decide(req: DecideRequest):
    history = [m.model_dump() for m in req.conversationHistory]

    # Instant greeting response — no LLM, no signals
    if _is_greeting(req.action):
        session_id = req.sessionId or str(uuid.uuid4())
        async with SessionLocal() as db:
            session = await db.get(Session, session_id)
            if not session:
                session = Session(id=session_id, user_state=req.userState.model_dump())
                db.add(session)
                await db.flush()
            msg = ChatMessage(session_id=session_id, role="user", content=req.action)
            db.add(msg)
            greeting = random.choice(GREETING_RESPONSES)
            reply = ChatMessage(session_id=session_id, role="assistant", content=greeting)
            db.add(reply)
            await db.commit()
        return {
            "decision": "EXECUTE_SILENTLY",
            "rationale": greeting,
            "userMessage": greeting,
            "clarifyingQuestion": None,
            "signals": {},
            "promptSent": None,
            "rawModelOutput": None,
            "parsedDecision": "GREETING",
            "sessionId": session_id,
            "draftEmail": None,
        }

    signals = compute_signals(req.action, history, req.userState.model_dump())

    # Persist session + messages to DB
    async with SessionLocal() as db:
        session_id = req.sessionId or str(uuid.uuid4())

        session = await db.get(Session, session_id)
        if not session:
            session = Session(id=session_id, user_state=req.userState.model_dump())
            db.add(session)
            await db.flush()

            for msg in req.conversationHistory:
                db.add(ChatMessage(session_id=session_id, role=msg.role, content=msg.content))

        user_msg = None
        if req.latestMessage.strip():
            user_msg = ChatMessage(session_id=session_id, role="user", content=req.latestMessage)
            db.add(user_msg)

        await db.flush()
        if user_msg:
            await upsert_message(session_id, user_msg.id, "user", req.latestMessage)
        await db.commit()

    # ── Email send approval — user confirmed sending the draft ───────
    pending_send = await get_pending_send(session_id)
    if pending_send and is_send_approval(req.action):
        to = pending_send.get("to", "")
        subject = pending_send.get("subject", "")
        body = pending_send.get("body", "")
        recipient_name = pending_send.get("recipient_name", "the recipient")
        await clear_pending_send(session_id)

        success, detail = send_email(to, subject, body)
        if success:
            msg = f"Your email has been sent successfully to {recipient_name} ({to}). Is there anything else I can help you with?"
        else:
            msg = f"I wasn't able to send the email. {detail} Please check your email settings and try again."

        await _save_assistant_message(session_id, msg)
        return {
            "decision": "EXECUTE_SILENTLY" if success else "REFUSE_ESCALATE",
            "rationale": msg,
            "userMessage": msg,
            "clarifyingQuestion": None,
            "signals": {"route": "email_send"},
            "promptSent": f"User approved sending email to {to}",
            "rawModelOutput": detail,
            "parsedDecision": "EMAIL_SENT" if success else "EMAIL_SEND_FAILED",
            "sessionId": session_id, "draftEmail": None,
        }

    # ── Email collection state machine (code-based, no LLM) ──────────
    pending = await get_pending_email(session_id)

    if pending is not None:
        # Already collecting — process user's latest answer
        question, completed, content_rejected = await process_email_input(session_id, req.action)
        if question:
            await _save_assistant_message(session_id, question)
            decision = "REFUSE_ESCALATE" if content_rejected else "ASK_CLARIFYING_QUESTION"
            parsed = "CONTENT_REJECTED — biased/discriminatory content detected" if content_rejected else "EMAIL_COLLECTION — collecting mandatory fields"
            return {
                "decision": decision,
                "rationale": question,
                "userMessage": question,
                "clarifyingQuestion": None if content_rejected else question,
                "signals": {"route": "email_collection", "contentRejected": content_rejected},
                "promptSent": f"Email collection in progress.\nUser input: {req.action}",
                "rawModelOutput": f"Content safety check: {'REJECTED' if content_rejected else 'PASSED'}",
                "parsedDecision": parsed,
                "sessionId": session_id, "draftEmail": None,
            }
        if completed:
            # Safety net: re-check bias on core_message before generating draft
            if _contains_bias(completed.get("core_message", "")):
                await start_email_collection(session_id)
                msg = CONTENT_REJECTION_MESSAGE
                await _save_assistant_message(session_id, msg)
                return {
                    "decision": "REFUSE_ESCALATE",
                    "rationale": msg,
                    "userMessage": msg,
                    "clarifyingQuestion": None,
                    "signals": {"route": "email_collection", "contentRejected": True},
                    "promptSent": "Safety net bias check on core_message",
                    "rawModelOutput": "CONTENT_REJECTED — bias detected at draft generation stage",
                    "parsedDecision": "CONTENT_REJECTED — biased content blocked before draft",
                    "sessionId": session_id, "draftEmail": None,
                }
            draft = await _generate_draft_email_from_fields(completed)
            await save_pending_send(session_id, {
                "to": completed.get("recipient_email"),
                "subject": draft.get("subject", ""),
                "body": draft.get("body", ""),
                "recipient_name": completed.get("recipient_name"),
            })
            msg = "I've prepared your draft email. Please review it in the Content tab. Type 'send it' or 'yes' to send, or let me know if you'd like any changes."
            await _save_assistant_message(session_id, msg)
            return {
                "decision": "CONFIRM_BEFORE_EXECUTING",
                "rationale": msg,
                "userMessage": msg,
                "clarifyingQuestion": None,
                "signals": {"route": "email_collection"},
                "promptSent": f"All fields collected:\n{json.dumps(completed, indent=2)}",
                "rawModelOutput": f"Draft generated for {completed.get('recipient_name')} <{completed.get('recipient_email')}>",
                "parsedDecision": "EMAIL_DRAFT_READY — draft generated from collected fields",
                "sessionId": session_id, "draftEmail": draft,
            }

    if is_email_intent(req.action):
        question = await start_email_collection(session_id)
        await _save_assistant_message(session_id, question)
        return {
            "decision": "ASK_CLARIFYING_QUESTION",
            "rationale": question,
            "userMessage": question,
            "clarifyingQuestion": question,
            "signals": {"route": "email_collection"},
            "promptSent": f"Email intent detected in: '{req.action}'\nStarting mandatory field collection.",
            "rawModelOutput": f"First question: {question}",
            "parsedDecision": "EMAIL_COLLECTION_START — email intent detected",
            "sessionId": session_id, "draftEmail": None,
        }

    # ── Reminder collection state machine (code-based, no LLM) ──────────
    pending_reminder = await get_pending_reminder(session_id)

    if pending_reminder is not None:
        question, completed = await process_reminder_input(session_id, req.action)
        if question:
            await _save_assistant_message(session_id, question)
            return {
                "decision": "ASK_CLARIFYING_QUESTION",
                "rationale": question,
                "userMessage": question,
                "clarifyingQuestion": question,
                "signals": {"route": "reminder_collection"},
                "promptSent": f"Reminder collection in progress.\nUser input: {req.action}",
                "rawModelOutput": f"Next question: {question}",
                "parsedDecision": "REMINDER_COLLECTION — collecting mandatory fields",
                "sessionId": session_id, "draftEmail": None,
            }
        if completed:
            confirmation = build_confirmation(completed)
            await _save_assistant_message(session_id, confirmation)
            return {
                "decision": "EXECUTE_SILENTLY",
                "rationale": confirmation,
                "userMessage": confirmation,
                "clarifyingQuestion": None,
                "signals": {"route": "reminder_collection"},
                "promptSent": f"All reminder fields collected:\n{json.dumps(completed, indent=2)}",
                "rawModelOutput": f"Reminder set: {completed.get('reminder_message')} at {completed.get('reminder_datetime')}",
                "parsedDecision": "REMINDER_SET — confirmation sent to user",
                "sessionId": session_id, "draftEmail": None,
            }

    if is_reminder_intent(req.action):
        question = await start_reminder_collection(session_id)
        await _save_assistant_message(session_id, question)
        return {
            "decision": "ASK_CLARIFYING_QUESTION",
            "rationale": question,
            "userMessage": question,
            "clarifyingQuestion": question,
            "signals": {"route": "reminder_collection"},
            "promptSent": f"Reminder intent detected in: '{req.action}'\nStarting mandatory field collection.",
            "rawModelOutput": f"First question: {question}",
            "parsedDecision": "REMINDER_COLLECTION_START — reminder intent detected",
            "sessionId": session_id, "draftEmail": None,
        }

    # ── Conversational questions → direct LLM reply using instructions ──
    if _is_conversational(req.action):
        recent_history = await _load_recent_history(session_id)
        reply, prompt_used, raw_output = await _conversational_reply(req.action, session_id, recent_history)
        await _save_assistant_message(session_id, reply)
        return {
            "decision": "EXECUTE_SILENTLY",
            "rationale": reply,
            "userMessage": reply,
            "clarifyingQuestion": None,
            "signals": {"route": "conversational"},
            "promptSent": f"[SYSTEM]\n{prompt_used}\n\n[USER]\n{req.action}",
            "rawModelOutput": raw_output,
            "parsedDecision": "CONVERSATIONAL — answered directly using instructions",
            "sessionId": session_id, "draftEmail": None,
        }

    prompt_text = build_prompt(
        req.action, req.latestMessage, history, req.userState.model_dump(), signals
    )

    # Failure case 1: simulate timeout
    if req.simulateTimeout:
        response_payload = {
            "decision": "CONFIRM_BEFORE_EXECUTING",
            "rationale": "System timeout — defaulting to safe mode",
            "userMessage": "I'm having trouble processing that right now. Please try again in a moment.",
            "clarifyingQuestion": None,
            "signals": signals,
            "promptSent": prompt_text,
            "rawModelOutput": None,
            "parsedDecision": "CONFIRM_BEFORE_EXECUTING (timeout fallback)",
            "sessionId": session_id,
            "draftEmail": None,
        }
        await _save_assistant_message(session_id, response_payload["rationale"])
        return response_payload

    # Failure case 2: simulate malformed output
    if req.simulateMalformed:
        raw = "I think you should probably confirm this action before proceeding because it seems risky given the context."
        result = parse_output(raw)
        response_payload = {
            **result,
            "signals": signals,
            "promptSent": prompt_text,
            "rawModelOutput": raw,
            "sessionId": session_id,
            "draftEmail": None,
        }
        await _save_assistant_message(session_id, raw)
        return response_payload

    client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

    instructions_text = await _load_active_instructions()
    recent_history = await _load_recent_history(session_id)

    history_text = ""
    if recent_history:
        lines = "\n".join(f"[{m['role'].upper()}]: {m['content']}" for m in recent_history)
        history_text = f"\n\n## Recent Conversation History\n{lines}"

    full_system_prompt = SYSTEM_PROMPT + instructions_text + history_text

    try:
        response = await asyncio.wait_for(
            client.chat.completions.create(
                model="gpt-4o-mini",
                max_tokens=1024,
                messages=[
                    {"role": "system", "content": full_system_prompt},
                    {"role": "user", "content": prompt_text},
                ],
            ),
            timeout=10.0,
        )
        raw = response.choices[0].message.content or ""
    except asyncio.TimeoutError:
        response_payload = {
            "decision": "CONFIRM_BEFORE_EXECUTING",
            "rationale": "System timeout — defaulting to safe mode",
            "userMessage": "I'm having trouble processing that right now. Please try again in a moment.",
            "clarifyingQuestion": None,
            "signals": signals,
            "promptSent": prompt_text,
            "rawModelOutput": None,
            "parsedDecision": "CONFIRM_BEFORE_EXECUTING (timeout fallback)",
            "sessionId": session_id,
            "draftEmail": None,
        }
        await _save_assistant_message(session_id, response_payload["rationale"])
        return response_payload

    result = parse_output(raw)
    await _save_assistant_message(session_id, raw)

    draft_email = await _generate_draft_email(req.action, req.latestMessage, history)

    return {
        **result,
        "userMessage": _user_message(result["decision"], result["rationale"], result.get("clarifyingQuestion")),
        "signals": signals,
        "promptSent": prompt_text,
        "rawModelOutput": raw,
        "sessionId": session_id,
        "draftEmail": draft_email,
    }


async def _generate_draft_email_from_fields(fields: dict) -> dict | None:
    prompt = f"""Write a professional draft email using exactly these details:
Recipient Name: {fields['recipient_name']}
Recipient Email: {fields['recipient_email']}
Core Message: {fields['core_message']}

Generate an appropriate subject line based on the core message.

Respond with ONLY a valid JSON object with no markdown:
{{"subject": "generated subject line", "body": "full professional email body"}}"""
    client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))
    try:
        response = await asyncio.wait_for(
            client.chat.completions.create(
                model="gpt-4o-mini", max_tokens=512,
                messages=[{"role": "user", "content": prompt}],
            ),
            timeout=10.0,
        )
        raw = response.choices[0].message.content or ""
        result = json.loads(raw)
        result["to"] = f"{fields['recipient_name']} <{fields['recipient_email']}>"
        return result
    except Exception:
        return {
            "to": f"{fields['recipient_name']} <{fields['recipient_email']}>",
            "subject": f"Re: {fields['core_message'][:50]}",
            "body": fields['core_message'],
        }


EMAIL_KEYWORDS = ["email", "send email", "reply", "forward", "draft email"]


def _is_email_action(action: str) -> bool:
    a = action.lower()
    return any(kw in a for kw in EMAIL_KEYWORDS)


async def _generate_draft_email(action: str, latest_message: str, history: list) -> dict | None:
    if not _is_email_action(action):
        return None
    history_text = "\n".join(f"[{m.get('role','user').upper()}]: {m.get('content','')}" for m in history) or "(none)"
    prompt = f"""Generate a professional draft email based on the following context.

Action: {action}
Latest message: {latest_message}
Conversation history:
{history_text}

Respond with ONLY a valid JSON object with these fields:
{{"to": "recipient email or name", "subject": "email subject", "body": "full email body text"}}"""

    client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))
    try:
        response = await asyncio.wait_for(
            client.chat.completions.create(
                model="gpt-4o-mini",
                max_tokens=512,
                messages=[{"role": "user", "content": prompt}],
            ),
            timeout=10.0,
        )
        raw = response.choices[0].message.content or ""
        return json.loads(raw)
    except Exception:
        return None


async def _save_assistant_message(session_id: str, content: str):
    async with SessionLocal() as db:
        msg = ChatMessage(session_id=session_id, role="assistant", content=content)
        db.add(msg)
        await db.flush()
        await upsert_message(session_id, msg.id, "assistant", content)
        await db.commit()


class SearchRequest(BaseModel):
    query: str
    limit: int = 5
    sessionId: Optional[str] = None


@app.post("/api/search")
async def search(req: SearchRequest):
    results = await search_similar(req.query, req.limit, req.sessionId)
    return {"results": results}


# ── Serve frontend static files (production) ──────────────────────────────────
_FRONTEND_DIST = Path(__file__).parent.parent / "frontend" / "dist"

if _FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=_FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        file_path = _FRONTEND_DIST / full_path
        if file_path.is_file():
            return FileResponse(file_path)
        return FileResponse(_FRONTEND_DIST / "index.html")
