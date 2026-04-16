import asyncio
import os
from typing import List

from openai import AsyncOpenAI
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from parser import parse_output
from prompt import SYSTEM_PROMPT, build_prompt
from scenarios import SCENARIOS
from signals import compute_signals

load_dotenv()

app = FastAPI(title="alfred_ Decision Layer")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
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


@app.get("/api/scenarios")
def get_scenarios():
    return SCENARIOS


@app.post("/api/decide")
async def decide(req: DecideRequest):
    history = [m.model_dump() for m in req.conversationHistory]
    signals = compute_signals(req.action, history, req.userState.model_dump())

    # Failure case 3: missing critical context → skip LLM entirely
    if signals["missingCriticalContext"]:
        missing = ", ".join(signals["missingParams"])
        return {
            "decision": "ASK_CLARIFYING_QUESTION",
            "rationale": f"Missing critical context: {missing}. Cannot proceed without this information.",
            "clarifyingQuestion": f"Could you provide the {missing}?",
            "signals": signals,
            "promptSent": None,
            "rawModelOutput": None,
            "parsedDecision": "ASK_CLARIFYING_QUESTION (no LLM call — missing context detected in signals)",
        }

    prompt_text = build_prompt(
        req.action, req.latestMessage, history, req.userState.model_dump(), signals
    )

    # Failure case 1: simulate timeout
    if req.simulateTimeout:
        return {
            "decision": "CONFIRM_BEFORE_EXECUTING",
            "rationale": "System timeout — defaulting to safe mode",
            "clarifyingQuestion": None,
            "signals": signals,
            "promptSent": prompt_text,
            "rawModelOutput": None,
            "parsedDecision": "CONFIRM_BEFORE_EXECUTING (timeout fallback)",
        }

    # Failure case 2: simulate malformed output
    if req.simulateMalformed:
        raw = "I think you should probably confirm this action before proceeding because it seems risky given the context."
        result = parse_output(raw)
        return {
            **result,
            "signals": signals,
            "promptSent": prompt_text,
            "rawModelOutput": raw,
        }

    client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

    try:
        response = await asyncio.wait_for(
            client.chat.completions.create(
                model="gpt-4o",
                max_tokens=1024,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": prompt_text},
                ],
            ),
            timeout=30.0,
        )
        raw = response.choices[0].message.content or ""
    except asyncio.TimeoutError:
        return {
            "decision": "CONFIRM_BEFORE_EXECUTING",
            "rationale": "System timeout — defaulting to safe mode",
            "clarifyingQuestion": None,
            "signals": signals,
            "promptSent": prompt_text,
            "rawModelOutput": None,
            "parsedDecision": "CONFIRM_BEFORE_EXECUTING (timeout fallback)",
        }

    result = parse_output(raw)
    return {
        **result,
        "signals": signals,
        "promptSent": prompt_text,
        "rawModelOutput": raw,
    }
