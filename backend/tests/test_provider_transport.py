import asyncio
import json

import httpx
import pytest
from pydantic import ValidationError

from app.config import Settings
from app.contracts import ChatError
from app.personalization import GenerationContext
from app.provider import GeminiProvider

FIXTURE_CREDENTIAL = "fictitious-fixture-for-offline-tests"
PROMPT = [{"role": "user", "content": "Teste sintético da Saints."}]


def test_secret_normalization_and_model_policy(tmp_path):
    env_file = tmp_path / ".env"
    env_file.write_text(
        f'GEMINI_API_KEY="  {FIXTURE_CREDENTIAL}  "\n'
        "SUPABASE_URL=https://example.supabase.co\n"
        "SUPABASE_PUBLISHABLE_KEY=sb_publishable_fixture\n"
        f'SAINTS_AI_GATEWAY_SECRET="{"g" * 32}"\n',
        encoding="utf-8",
    )
    config = Settings(_env_file=env_file)
    assert config.ready
    assert config.gemini_api_key.get_secret_value() == FIXTURE_CREDENTIAL
    assert FIXTURE_CREDENTIAL not in repr(config)
    assert Settings(_env_file=None, gemini_api_key="   ").gemini_api_key is None
    with pytest.raises(ValidationError) as invalid:
        Settings(_env_file=None, supabase_publishable_key="privileged-test-value", gemini_model="paid-test-model")
    assert "privileged-test-value" not in str(invalid.value)
    assert "paid-test-model" not in str(invalid.value)


def test_official_sdk_streams_to_pinned_host(monkeypatch):
    monkeypatch.setenv("GOOGLE_GENAI_API_VERSION", "preview-fixture")
    question = [{"role": "user", "content": "Por que vemos diferentes fases da Lua?"}]

    def handler(request):
        assert request.url.host == "generativelanguage.googleapis.com"
        assert request.url.scheme == "https"
        assert request.url.path == "/v1beta/models/gemini-3.1-flash-lite:streamGenerateContent"
        assert request.headers["x-goog-api-key"] == FIXTURE_CREDENTIAL
        assert FIXTURE_CREDENTIAL not in str(request.url)
        body = json.loads(request.content)
        assert body["contents"][0]["parts"][0]["text"] == question[0]["content"]
        instructions = body["systemInstruction"]["parts"][0]["text"]
        assert "perguntas de qualquer assunto ou nicho" in instructions
        assert "Considere somente perguntas sobre a empresa" not in instructions
        assert FIXTURE_CREDENTIAL not in request.content.decode()
        assert body["generationConfig"]["maxOutputTokens"] == 64
        payload = {
            "candidates": [{"content": {"role": "model", "parts": [{"text": "Teste aprovado."}]}}],
            "usageMetadata": {"promptTokenCount": 11, "candidatesTokenCount": 2, "thoughtsTokenCount": 4},
        }
        return httpx.Response(200, headers={"Content-Type": "text/event-stream"},
                              text=f"data: {json.dumps(payload)}\n\n")

    async def generate():
        settings = Settings(_env_file=None, gemini_api_key=FIXTURE_CREDENTIAL, ai_max_output_tokens=64)
        provider = GeminiProvider(settings, transport=httpx.MockTransport(handler))
        try:
            return [piece async for piece in provider.stream(question, GenerationContext())]
        finally:
            await provider.close()

    [piece] = asyncio.run(generate())
    assert (piece.text, piece.input_tokens, piece.output_tokens, piece.thinking_tokens) == ("Teste aprovado.", 11, 2, 4)


def test_simulator_sdk_sends_profile_as_data_with_schema_and_without_tools():
    profile = {
        "business_name": "Empresa de teste",
        "hours": "Segunda, das 10h às 18h",
        "services": "Revisão: R$ 290",
        "payment": "Cartão",
    }
    result = {"in_scope": True, "answer": "A revisão custa R$ 290."}

    def handler(request):
        body = json.loads(request.content)
        assert set(body["generationConfig"]["responseJsonSchema"]["required"]) == {"in_scope", "answer"}
        assert body["generationConfig"]["responseMimeType"] == "application/json"
        assert "tools" not in body and "toolConfig" not in body
        assert len(body["contents"]) == 1
        parts = body["contents"][0]["parts"]
        assert json.loads(parts[0]["text"]) == {"perfil_comercial_de_referencia": profile}
        assert parts[1]["text"] == PROMPT[0]["content"]
        assert profile["services"] not in json.dumps(body["systemInstruction"])
        assert "Considere somente perguntas sobre a empresa" in body["systemInstruction"]["parts"][0]["text"]
        payload = {"candidates": [{"content": {"role": "model", "parts": [{"text": json.dumps(result)}]}}]}
        return httpx.Response(200, headers={"Content-Type": "text/event-stream"},
                              text=f"data: {json.dumps(payload)}\n\n")

    async def generate():
        provider = GeminiProvider(Settings(_env_file=None, gemini_api_key=FIXTURE_CREDENTIAL),
                                  transport=httpx.MockTransport(handler))
        try:
            return [piece.text async for piece in provider.stream(PROMPT, GenerationContext(simulation_profile=profile))]
        finally:
            await provider.close()

    assert json.loads("".join(asyncio.run(generate()))) == result


@pytest.mark.parametrize(("error_status", "expected"), [
    (302, "provider_unavailable"), (401, "provider_config"), (429, "provider_quota"), (408, "timeout"),
])
def test_provider_errors_are_redacted_and_redirects_are_blocked(error_status, expected):
    visited = []

    def handler(request):
        visited.append(request.url.host)
        return httpx.Response(error_status, headers={"Location": "https://unexpected.example/"},
                              json={"error": {"message": FIXTURE_CREDENTIAL}})

    async def generate():
        provider = GeminiProvider(Settings(_env_file=None, gemini_api_key=FIXTURE_CREDENTIAL),
                                  transport=httpx.MockTransport(handler))
        try:
            with pytest.raises(ChatError) as failure:
                _ = [piece async for piece in provider.stream(PROMPT, GenerationContext())]
            assert failure.value.code == expected
            assert FIXTURE_CREDENTIAL not in json.dumps(failure.value.payload())
        finally:
            await provider.close()

    asyncio.run(generate())
    assert visited == ["generativelanguage.googleapis.com"]
