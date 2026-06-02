"""
pytest configuration and shared fixtures.
Run with: pytest backend/tests/ -v --cov=app --cov-report=term-missing
"""

import asyncio
import io
import struct
import wave
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from unittest.mock import AsyncMock, MagicMock

from app.main import app
from app.db.session import Base, get_db
from app.core.security import create_access_token, hash_password
from app.db.models import User
import uuid

# ── In-memory SQLite for tests ─────────────────────────────────
TEST_DB_URL = "sqlite+aiosqlite:///:memory:"

test_engine = create_async_engine(TEST_DB_URL, echo=False)
TestSessionLocal = async_sessionmaker(test_engine, expire_on_commit=False)


async def override_get_db():
    async with TestSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.get_event_loop_policy().new_event_loop()
    yield loop
    loop.close()


@pytest_asyncio.fixture(scope="session", autouse=True)
async def setup_db():
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest_asyncio.fixture
async def db_session() -> AsyncSession:
    async with TestSessionLocal() as session:
        yield session


def make_mock_model_loader():
    """Return a mock ModelLoader that always returns 0.8 (AI-generated)."""
    loader = MagicMock()
    loader.is_loaded = True
    loader.predict_cnn = MagicMock(return_value=0.85)
    loader.predict_svm = MagicMock(return_value=0.75)
    loader.svm = MagicMock()
    return loader


@pytest_asyncio.fixture
async def client():
    app.dependency_overrides[get_db] = override_get_db

    # Mock model loader on app state
    mock_loader = make_mock_model_loader()
    app.state.model_loader = mock_loader

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as c:
        yield c

    app.dependency_overrides.clear()


@pytest_asyncio.fixture
async def test_user(db_session: AsyncSession) -> User:
    user = User(
        id=uuid.uuid4(),
        email="test@VoxyShield.io",
        hashed_password=hash_password("testpassword123"),
        full_name="Test User",
        is_active=True,
    )
    db_session.add(user)
    await db_session.commit()
    return user


@pytest_asyncio.fixture
async def auth_headers(test_user: User) -> dict:
    token = create_access_token(str(test_user.id))
    return {"Authorization": f"Bearer {token}"}


def make_wav_bytes(duration_s: float = 3.0, sample_rate: int = 16000) -> bytes:
    """Generate a valid WAV file bytes (sine wave at 440 Hz)."""
    import math
    n_samples = int(sample_rate * duration_s)
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)  # 16-bit
        wf.setframerate(sample_rate)
        for i in range(n_samples):
            val = int(32767 * 0.3 * math.sin(2 * math.pi * 440 * i / sample_rate))
            wf.writeframes(struct.pack('<h', val))
    return buf.getvalue()
