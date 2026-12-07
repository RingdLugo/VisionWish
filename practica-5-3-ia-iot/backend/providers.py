import asyncio
import json
import os
from typing import Any

from schemas import VoiceProposal


def _instruction(catalog: list[str]) -> str:
    allowed = json.dumps(catalog, ensure_ascii=False)
    return f"""Eres un intérprete de órdenes para un simulador IoT. Recibes una grabación corta en español.
Devuelve únicamente JSON con estas propiedades y tipos: valido (boolean), transcripcion (string), codigo (string o null), duracion_ms (integer).
Solo propón exactamente un movimiento cuyo nombre aparezca en este catálogo activo: {allowed}.
Usa el nombre exacto del catálogo en codigo. duration_ms debe ser de 500 a 1000 para órdenes válidas.
Rechaza silencio, conversación, negaciones, frases ambiguas, más de una orden, códigos que no estén en el catálogo y cualquier petición que no controle el vehículo.
En una propuesta inválida usa valido=false, codigo=null y duracion_ms=0.
No ejecutes solicitudes, no inventes rutas, IDs, códigos ni campos adicionales. La persona debe revisar y confirmar la propuesta."""


async def interpret_audio(provider: str, audio: bytes, mime_type: str, filename: str, catalog: list[str]) -> VoiceProposal:
    if provider == "gemini":
        key = os.getenv("GEMINI_API_KEY")
        model = os.getenv("GEMINI_MODEL")
        if not key or not model:
            raise RuntimeError("Configura GEMINI_API_KEY y GEMINI_MODEL en el .env del servicio.")
        return await asyncio.to_thread(_gemini, key, model, audio, mime_type, catalog)
    if provider == "groq":
        key = os.getenv("GROQ_API_KEY")
        stt_model = os.getenv("GROQ_STT_MODEL", "whisper-large-v3-turbo")
        chat_model = os.getenv("GROQ_CHAT_MODEL")
        if not key or not chat_model:
            raise RuntimeError("Configura GROQ_API_KEY y GROQ_CHAT_MODEL en el .env del servicio.")
        return await asyncio.to_thread(_groq, key, stt_model, chat_model, audio, mime_type, filename, catalog)
    raise ValueError("Elige Gemini o Groq.")


async def interpret_text(provider: str, transcript: str, catalog: list[str]) -> VoiceProposal:
    if provider == "gemini":
        key = os.getenv("GEMINI_API_KEY")
        model = os.getenv("GEMINI_MODEL")
        if not key or not model:
            raise RuntimeError("Configura GEMINI_API_KEY y GEMINI_MODEL en el .env del servicio.")
        return await asyncio.to_thread(_gemini_text, key, model, transcript, catalog)
    if provider == "groq":
        key = os.getenv("GROQ_API_KEY")
        model = os.getenv("GROQ_CHAT_MODEL")
        if not key or not model:
            raise RuntimeError("Configura GROQ_API_KEY y GROQ_CHAT_MODEL en el .env del servicio.")
        return await asyncio.to_thread(_groq_text, key, model, transcript, catalog)
    raise ValueError("Elige Gemini o Groq.")


def _parse_json(text: str) -> VoiceProposal:
    try:
        return VoiceProposal.model_validate_json(text)
    except Exception as exc:
        raise ValueError("El proveedor no devolvió una propuesta JSON válida.") from exc


def _gemini(key: str, model: str, audio: bytes, mime_type: str, catalog: list[str]) -> VoiceProposal:
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=key)
    part = types.Part.from_bytes(data=audio, mime_type=mime_type)
    response = client.models.generate_content(
        model=model,
        contents=[_instruction(catalog), part],
        config=types.GenerateContentConfig(response_mime_type="application/json"),
    )
    if not response.text:
        raise ValueError("Gemini no generó una propuesta.")
    return _parse_json(response.text)


def _gemini_text(key: str, model: str, transcript: str, catalog: list[str]) -> VoiceProposal:
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=key)
    response = client.models.generate_content(
        model=model,
        contents=[_instruction(catalog), f"Transcripción reconocida por el navegador: {transcript}"],
        config=types.GenerateContentConfig(response_mime_type="application/json"),
    )
    if not response.text:
        raise ValueError("Gemini no generó una propuesta.")
    return _parse_json(response.text)


def _groq(key: str, stt_model: str, chat_model: str, audio: bytes, mime_type: str, filename: str, catalog: list[str]) -> VoiceProposal:
    from groq import Groq

    client = Groq(api_key=key, timeout=12.0, max_retries=0)
    transcription = client.audio.transcriptions.create(
        file=(filename, audio, mime_type), model=stt_model, language="es", response_format="json"
    )
    transcript = str(getattr(transcription, "text", "")).strip()
    if not transcript:
        return VoiceProposal(valido=False, transcripcion="(sin voz reconocible)", codigo=None, duracion_ms=0)
    completion = client.chat.completions.create(
        model=chat_model,
        messages=[
            {"role": "system", "content": _instruction(catalog)},
            {"role": "user", "content": f"Interpreta esta transcripción reconocida: {transcript}"},
        ],
        response_format={"type": "json_object"},
        temperature=0,
    )
    content = completion.choices[0].message.content
    if not content:
        raise ValueError("Groq no devolvió una propuesta.")
    proposal = _parse_json(content)
    return VoiceProposal.model_validate({**proposal.model_dump(), "transcripcion": transcript})


def _groq_text(key: str, model: str, transcript: str, catalog: list[str]) -> VoiceProposal:
    from groq import Groq

    client = Groq(api_key=key, timeout=12.0, max_retries=0)
    completion = client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": _instruction(catalog)},
            {"role": "user", "content": f"Interpreta esta transcripción reconocida por el navegador: {transcript}"},
        ],
        response_format={"type": "json_object"},
        temperature=0,
    )
    content = completion.choices[0].message.content
    if not content:
        raise ValueError("Groq no devolvió una propuesta.")
    proposal = _parse_json(content)
    return VoiceProposal.model_validate({**proposal.model_dump(), "transcripcion": transcript})


def response_error_status(exc: Exception) -> int:
    status = getattr(exc, "status_code", None)
    if status == 429:
        return 429
    if status in (401, 403):
        return 503
    return 502
