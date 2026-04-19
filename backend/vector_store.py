import os
import uuid
from dotenv import load_dotenv
from openai import AsyncOpenAI
from qdrant_client import AsyncQdrantClient
from qdrant_client.models import Distance, VectorParams, PointStruct

load_dotenv()

COLLECTION = "alfred_messages"
EMBEDDING_MODEL = "text-embedding-3-small"
VECTOR_SIZE = 1536  # text-embedding-3-small output dimension

_qdrant: AsyncQdrantClient | None = None
_openai: AsyncOpenAI | None = None


def _get_qdrant() -> AsyncQdrantClient:
    global _qdrant
    if _qdrant is None:
        qdrant_url = os.getenv("QDRANT_URL")
        if qdrant_url:
            _qdrant = AsyncQdrantClient(url=qdrant_url, api_key=os.getenv("QDRANT_API_KEY"))
        else:
            _qdrant = AsyncQdrantClient(":memory:")
    return _qdrant


def _get_openai() -> AsyncOpenAI:
    global _openai
    if _openai is None:
        _openai = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))
    return _openai


async def ensure_collection():
    client = _get_qdrant()
    existing = await client.get_collections()
    names = [c.name for c in existing.collections]
    if COLLECTION not in names:
        await client.create_collection(
            collection_name=COLLECTION,
            vectors_config=VectorParams(size=VECTOR_SIZE, distance=Distance.COSINE),
        )


async def _embed(text: str) -> list[float]:
    openai = _get_openai()
    response = await openai.embeddings.create(model=EMBEDDING_MODEL, input=text)
    return response.data[0].embedding


async def upsert_message(
    session_id: str,
    message_id: int,
    role: str,
    content: str,
    extra: dict | None = None,
):
    vector = await _embed(content)
    payload = {
        "session_id": session_id,
        "message_id": message_id,
        "role": role,
        "content": content,
        **(extra or {}),
    }
    client = _get_qdrant()
    await client.upsert(
        collection_name=COLLECTION,
        points=[PointStruct(id=str(uuid.uuid4()), vector=vector, payload=payload)],
    )


async def search_similar(query: str, limit: int = 5, session_id: str | None = None) -> list[dict]:
    vector = await _embed(query)
    client = _get_qdrant()

    scroll_filter = None
    if session_id:
        from qdrant_client.models import Filter, FieldCondition, MatchValue
        scroll_filter = Filter(
            must=[FieldCondition(key="session_id", match=MatchValue(value=session_id))]
        )

    results = await client.search(
        collection_name=COLLECTION,
        query_vector=vector,
        limit=limit,
        query_filter=scroll_filter,
        with_payload=True,
    )
    return [{"score": r.score, **r.payload} for r in results]
