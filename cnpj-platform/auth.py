"""Autenticação simples da plataforma de consulta CNPJ.

Usuários ficam na tabela public.consulta_users (Postgres do Supabase).
Senha: PBKDF2-HMAC-SHA256 com salt. Sessão: token HMAC assinado.
"""
import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from datetime import datetime, timezone

SECRET = os.environ.get("CONSULTA_AUTH_SECRET", "troque-esta-chave-em-producao")
TOKEN_TTL = 60 * 60 * 12  # 12 horas


def hash_senha(senha: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", senha.encode(), salt, 200000)
    return f"pbkdf2_sha256${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


def verificar_senha(senha: str, stored: str) -> bool:
    try:
        algo, salt_b64, dk_b64 = stored.split("$")
        if algo != "pbkdf2_sha256":
            return False
        salt = base64.b64decode(salt_b64)
        dk = hashlib.pbkdf2_hmac("sha256", senha.encode(), salt, 200000)
        return hmac.compare_digest(base64.b64encode(dk).decode(), dk_b64)
    except Exception:
        return False


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def criar_token(username: str, role: str) -> str:
    payload = {"u": username, "r": role, "exp": int(time.time()) + TOKEN_TTL}
    body = _b64url(json.dumps(payload, separators=(",", ":")).encode())
    sig = _b64url(hmac.new(SECRET.encode(), body.encode(), hashlib.sha256).digest())
    return f"{body}.{sig}"


def validar_token(token: str | None):
    if not token or "." not in token:
        return None
    body, sig = token.rsplit(".", 1)
    esperado = _b64url(hmac.new(SECRET.encode(), body.encode(), hashlib.sha256).digest())
    if not hmac.compare_digest(sig, esperado):
        return None
    try:
        payload = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
        if payload.get("exp", 0) < time.time():
            return None
        return payload
    except Exception:
        return None
