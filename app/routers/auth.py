"""Авторизация по email и через настроенные провайдеры OAuth."""
import base64
import hashlib
import logging
import secrets
import time
from urllib.parse import quote, urlencode

import httpx
import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.config import settings
from app.database import get_db
from app.models import User,Base,Scoped
from app.tenant import digest
from sqlalchemy import Column,String,Integer,DateTime
from datetime import datetime,timedelta
from app.tenant import register_user
from app.security import ALGO, create_token, decode_token, get_current_user, hash_password, verify_password

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["Auth"])


# ---------- Схемы ----------

class RegisterIn(BaseModel):
    company: str | None = None
    invite: str | None = None
    email: str
    password: str
    name: str | None = None


class LoginIn(BaseModel):
    email: str
    password: str


# ---------- Helpers ----------

COOKIE_NAME = "omnicrm_session"
COOKIE_MAX_AGE = 30 * 86_400


class LoginSession(Scoped,Base):
    __tablename__="login_sessions"
    key=Column(String(64),primary_key=True)
    uid=Column(Integer,index=True)
    expires=Column(DateTime)


async def _start(db,response,user):
    token=secrets.token_urlsafe(36)
    db.add(LoginSession(key=digest(token),uid=user.id,organization_id=user.organization_id,
                        expires=datetime.utcnow()+timedelta(seconds=COOKIE_MAX_AGE)))
    await db.commit()
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=COOKIE_MAX_AGE,
        httponly=True,
        secure=settings.APP_URL.startswith("https://"),
        samesite="lax",
        path="/",
    )


def _user_dict(u: User) -> dict:
    return {
        "id": u.id,
        "organization_id":u.organization_id,
        "email": u.email,
        "name": u.name or (u.email.split("@")[0] if u.email else "Пользователь"),
        "avatar_url": u.avatar_url,
        "provider": u.provider,
    }


def _base_url(request: Request) -> str:
    proto = request.headers.get("x-forwarded-proto", request.url.scheme)
    host = request.headers.get("x-forwarded-host") or request.headers.get("host") or request.url.netloc
    return f"{proto}://{host}"


def _callback_url(request: Request, provider: str) -> str:
    return f"{_base_url(request)}/auth/{provider}/callback"


# Адрес фронтенда для возврата после OAuth.
# В песочнице это прокси-домен (см. APP_URL в .env), локально — "/".
_APP_URL = settings.APP_URL.rstrip("/") if getattr(settings, "APP_URL", "") else ""


async def _login_redirect(db,user):
    resp=RedirectResponse(url=f"{_APP_URL}/")
    resp.delete_cookie("oauth_vk")
    resp.delete_cookie("oauth_google")
    await _start(db,resp,user)
    return resp


async def get_or_create_user(
    db: AsyncSession,
    *,
    provider: str,
    provider_id: str,
    email: str | None,
    name: str | None,
    avatar: str | None = None,
) -> User:
    # 1) уже входил через этого провайдера
    result = await db.execute(
        select(User).where(User.provider == provider, User.provider_id == provider_id)
    )
    user = result.scalar_one_or_none()
    if user:
        return user

    # 2) есть аккаунт с тем же email — привязываем провайдера
    if email:
        result = await db.execute(select(User).where(User.email == email.lower()))
        user = result.scalar_one_or_none()
        if user:
            raise HTTPException(409,"Войдите исходным способом")

    # 3) создаём нового
    user = User(
        email=(email or f"{provider}_{provider_id}@omnicrm.local").lower(),
        name=name or "Пользователь",
        avatar_url=avatar,
        provider=provider,
        provider_id=provider_id,
    )
    if settings.REGISTRATION_CODE:
        raise HTTPException(403,"Требуется приглашение")
    await register_user(db,user)
    return user


# ---------- Демо-аккаунты OAuth (когда ключи не настроены) ----------

DEMO_ACCOUNTS = {
    "google": {
        "provider_id": "demo-google-1",
        "email": "demo.google@omnicrm.ru",
        "name": "Алексей Смирнов",
    },
    "vk": {
        "provider_id": "demo-vk-1",
        "email": "demo.vk@omnicrm.ru",
        "name": "Мария Кузнецова",
    },
}


def _oauth_configured(provider: str) -> bool:
    if provider == "google":
        return bool(settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET)
    return bool(settings.VK_CLIENT_ID and settings.VK_CLIENT_SECRET)


@router.post("/register")
async def register(data: RegisterIn, response: Response, db: AsyncSession = Depends(get_db)):
    email = data.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=422, detail="Введите корректный email")
    if len(data.password) < 6:
        raise HTTPException(status_code=422, detail="Пароль должен быть не короче 6 символов")

    exists = await db.execute(select(User).where(User.email == email))
    if exists.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Пользователь с таким email уже зарегистрирован")

    user = User(
        email=email,
        name=(data.name or "").strip() or email.split("@")[0],
        provider="email",
        password_hash=hash_password(data.password),
    )
    invite=data.invite
    if settings.REGISTRATION_CODE:
        if not invite:
            raise HTTPException(403,"Введите код владельца или приглашение")
        if secrets.compare_digest(invite.encode(),settings.REGISTRATION_CODE.encode()):
            invite=None
    await register_user(db,user,data.company,invite)

    await _start(db,response,user)
    return {"user": _user_dict(user)}


@router.post("/login")
async def login(data: LoginIn, response: Response, db: AsyncSession = Depends(get_db)):
    email = data.email.strip().lower()
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if not user or not user.password_hash or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Неверный email или пароль")

    await _start(db,response,user)
    return {"user": _user_dict(user)}


@router.post("/logout")
async def logout(request:Request,response: Response,db:AsyncSession=Depends(get_db)):
    session=await db.get(LoginSession,digest(request.cookies.get(COOKIE_NAME,"")))
    if session:
        await db.delete(session)
        await db.commit()
    response.delete_cookie(COOKIE_NAME,path="/")
    return {"status":"ok"}


@router.get("/me")
async def me(request:Request,db:AsyncSession=Depends(get_db)):
    session=await db.get(LoginSession,digest(request.cookies.get(COOKIE_NAME,"")))
    if not session or session.expires<=datetime.utcnow():
        raise HTTPException(401)
    user=await db.get(User,session.uid)
    if not user or user.organization_id!=session.organization_id:
        raise HTTPException(401)
    return _user_dict(user)


# ---------- Google OAuth ----------

@router.get("/google/login")
async def google_login(request: Request, db: AsyncSession = Depends(get_db)):
    if not _oauth_configured("google"):
        return RedirectResponse(f"{_APP_URL}/?auth_error=Google+OAuth+не+настроен")

    state=secrets.token_urlsafe(32)
    params = urlencode(
        {
            "client_id": settings.GOOGLE_CLIENT_ID,
            "redirect_uri": _callback_url(request, "google"),
            "response_type": "code",
            "scope": "openid email profile",
            "access_type": "online",
            "prompt": "select_account",
            "state": state,
        }
    )
    response=RedirectResponse(url=f"https://accounts.google.com/o/oauth2/v2/auth?{params}")
    response.set_cookie("oauth_google",digest(state),max_age=600,httponly=True,secure=_APP_URL.startswith("https://"),samesite="lax")
    return response


@router.get("/google/callback")
async def google_callback(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    if error or not code or not state or digest(state)!=request.cookies.get("oauth_google"):
        return RedirectResponse(url="/?auth_error=google_denied")

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            tok_resp = await client.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "client_id": settings.GOOGLE_CLIENT_ID,
                    "client_secret": settings.GOOGLE_CLIENT_SECRET,
                    "code": code,
                    "grant_type": "authorization_code",
                    "redirect_uri": _callback_url(request, "google"),
                },
            )
            tok_resp.raise_for_status()
            access_token = tok_resp.json()["access_token"]

            info_resp = await client.get(
                "https://www.googleapis.com/oauth2/v3/userinfo",
                headers={"Authorization": f"Bearer {access_token}"},
            )
            info_resp.raise_for_status()
            info = info_resp.json()
    except Exception:
        logger.exception("Google OAuth failed")
        return RedirectResponse(url="/?auth_error=google_failed")

    user = await get_or_create_user(
        db,
        provider="google",
        provider_id=str(info.get("sub")),
        email=info.get("email"),
        name=info.get("name"),
        avatar=info.get("picture"),
    )
    return await _login_redirect(db,user)


# ---------- VK ID OAuth (PKCE) ----------

def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


@router.get("/vk/login")
async def vk_login(request: Request, db: AsyncSession = Depends(get_db)):
    if not _oauth_configured("vk"):
        return RedirectResponse(f"{_APP_URL}/?auth_error=VK+OAuth+не+настроен")

    verifier = secrets.token_urlsafe(48)
    challenge = _b64url(hashlib.sha256(verifier.encode()).digest())
    state = jwt.encode(
        {"provider": "vk", "cv": verifier, "exp": int(time.time()) + 600},
        settings.JWT_SECRET,
        algorithm=ALGO,
    )
    params = urlencode(
        {
            "response_type": "code",
            "client_id": settings.VK_CLIENT_ID,
            "redirect_uri": _callback_url(request, "vk"),
            "scope": "email",
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "v": "2.1",
        }
    )
    response=RedirectResponse(url=f"https://id.vk.com/authorize?{params}")
    response.set_cookie("oauth_vk",digest(state),max_age=600,httponly=True,secure=_APP_URL.startswith("https://"),samesite="lax")
    return response


@router.get("/vk/callback")
async def vk_callback(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    device_id: str = "",
    error: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    if error or not code or not state or digest(state)!=request.cookies.get("oauth_vk"):
        return RedirectResponse(url="/?auth_error=vk_denied")

    try:
        payload = jwt.decode(state, settings.JWT_SECRET, algorithms=[ALGO])
        verifier = payload["cv"]
    except Exception:
        return RedirectResponse(url="/?auth_error=vk_bad_state")

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            tok_resp = await client.post(
                "https://id.vk.com/oauth2/auth",
                data={
                    "grant_type": "authorization_code",
                    "code": code,
                    "code_verifier": verifier,
                    "client_id": settings.VK_CLIENT_ID,
                    "redirect_uri": _callback_url(request, "vk"),
                    "device_id": device_id,
                },
            )
            tok_resp.raise_for_status()
            tj = tok_resp.json()

            info_resp = await client.post(
                "https://id.vk.com/oauth2/user_info",
                data={"access_token": tj["access_token"], "client_id": settings.VK_CLIENT_ID},
            )
            info_resp.raise_for_status()
            ij = info_resp.json().get("user", {})
    except Exception:
        logger.exception("VK OAuth failed")
        return RedirectResponse(url="/?auth_error=vk_failed")

    name = " ".join(filter(None, [ij.get("first_name"), ij.get("last_name")])) or "Пользователь VK"
    user = await get_or_create_user(
        db,
        provider="vk",
        provider_id=str(tj.get("user_id") or ij.get("user_id")),
        email=ij.get("email"),
        name=name,
        avatar=ij.get("avatar"),
    )
    return await _login_redirect(db,user)
