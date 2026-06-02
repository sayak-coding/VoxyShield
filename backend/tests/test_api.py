"""Integration tests for API endpoints."""

import pytest
import pytest_asyncio
from httpx import AsyncClient
from tests.conftest import make_wav_bytes


class TestAuth:
    @pytest.mark.asyncio
    async def test_register_success(self, client: AsyncClient):
        res = await client.post('/auth/register', json={
            'email': 'newuser@test.com',
            'password': 'securepass123',
            'full_name': 'New User',
        })
        assert res.status_code == 201
        data = res.json()
        assert data['email'] == 'newuser@test.com'
        assert 'id' in data
        assert 'hashed_password' not in data

    @pytest.mark.asyncio
    async def test_register_duplicate_email(self, client: AsyncClient):
        payload = {'email': 'dup@test.com', 'password': 'pass12345678'}
        await client.post('/auth/register', json=payload)
        res = await client.post('/auth/register', json=payload)
        assert res.status_code == 409

    @pytest.mark.asyncio
    async def test_login_success(self, client: AsyncClient):
        await client.post('/auth/register', json={'email': 'login@test.com', 'password': 'mypassword1'})
        res = await client.post('/auth/login', json={'email': 'login@test.com', 'password': 'mypassword1'})
        assert res.status_code == 200
        data = res.json()
        assert 'access_token' in data
        assert 'refresh_token' in data
        assert data['token_type'] == 'bearer'

    @pytest.mark.asyncio
    async def test_login_wrong_password(self, client: AsyncClient):
        await client.post('/auth/register', json={'email': 'wp@test.com', 'password': 'correct123'})
        res = await client.post('/auth/login', json={'email': 'wp@test.com', 'password': 'wrongpass'})
        assert res.status_code == 401

    @pytest.mark.asyncio
    async def test_me_requires_auth(self, client: AsyncClient):
        res = await client.get('/auth/me')
        assert res.status_code == 401

    @pytest.mark.asyncio
    async def test_me_with_auth(self, client: AsyncClient, auth_headers: dict):
        res = await client.get('/auth/me', headers=auth_headers)
        assert res.status_code == 200
        assert res.json()['email'] == 'test@VoxyShield.io'

    @pytest.mark.asyncio
    async def test_refresh_token(self, client: AsyncClient):
        await client.post('/auth/register', json={'email': 'ref@test.com', 'password': 'refpass123'})
        login = await client.post('/auth/login', json={'email': 'ref@test.com', 'password': 'refpass123'})
        refresh = login.json()['refresh_token']
        res = await client.post('/auth/refresh', json={'refresh_token': refresh})
        assert res.status_code == 200
        assert 'access_token' in res.json()


class TestDetect:
    @pytest.mark.asyncio
    async def test_upload_requires_auth(self, client: AsyncClient):
        wav = make_wav_bytes()
        res = await client.post(
            '/detect/upload',
            files={'file': ('test.wav', wav, 'audio/wav')},
        )
        assert res.status_code == 401

    @pytest.mark.asyncio
    async def test_upload_valid_wav(self, client: AsyncClient, auth_headers: dict):
        wav = make_wav_bytes(duration_s=3.0)
        res = await client.post(
            '/detect/upload',
            files={'file': ('test.wav', wav, 'audio/wav')},
            headers=auth_headers,
        )
        assert res.status_code == 201
        data = res.json()
        assert data['label'] in ('human', 'ai_generated')
        assert 0.0 <= data['confidence'] <= 1.0
        assert data['processing_ms'] > 0
        assert 'id' in data

    @pytest.mark.asyncio
    async def test_upload_invalid_format(self, client: AsyncClient, auth_headers: dict):
        res = await client.post(
            '/detect/upload',
            files={'file': ('test.txt', b'not audio', 'text/plain')},
            headers=auth_headers,
        )
        assert res.status_code == 415

    @pytest.mark.asyncio
    async def test_upload_result_stored_in_history(self, client: AsyncClient, auth_headers: dict):
        wav = make_wav_bytes()
        upload_res = await client.post(
            '/detect/upload',
            files={'file': ('stored.wav', wav, 'audio/wav')},
            headers=auth_headers,
        )
        assert upload_res.status_code == 201
        detection_id = upload_res.json()['id']

        hist_res = await client.get('/history', headers=auth_headers)
        assert hist_res.status_code == 200
        ids = [item['id'] for item in hist_res.json()['items']]
        assert detection_id in ids

    @pytest.mark.asyncio
    async def test_explain_flag_returns_feature_importance(self, client: AsyncClient, auth_headers: dict):
        wav = make_wav_bytes()
        res = await client.post(
            '/detect/upload?explain=true',
            files={'file': ('expl.wav', wav, 'audio/wav')},
            headers=auth_headers,
        )
        assert res.status_code == 201
        data = res.json()
        assert data.get('feature_importance') is not None


class TestHistory:
    @pytest.mark.asyncio
    async def test_history_empty_initially(self, client: AsyncClient):
        # Register a fresh user
        await client.post('/auth/register', json={'email': 'fresh@test.com', 'password': 'freshpass1'})
        login = await client.post('/auth/login', json={'email': 'fresh@test.com', 'password': 'freshpass1'})
        headers = {'Authorization': f"Bearer {login.json()['access_token']}"}
        res = await client.get('/history', headers=headers)
        assert res.status_code == 200
        assert res.json()['total'] == 0

    @pytest.mark.asyncio
    async def test_stats_endpoint(self, client: AsyncClient, auth_headers: dict):
        res = await client.get('/history/stats', headers=auth_headers)
        assert res.status_code == 200
        data = res.json()
        assert 'total' in data
        assert 'ai_percentage' in data


class TestHealth:
    @pytest.mark.asyncio
    async def test_health_returns_200(self, client: AsyncClient):
        res = await client.get('/health')
        assert res.status_code == 200
        data = res.json()
        assert 'status' in data
        assert 'version' in data
