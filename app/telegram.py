"""Transport adapter. Business changes are handled by crm.receive."""
import secrets
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from app.database import get_db
from app.tenant import Organization, credentials, scope
from app.studio import Event
from app.crm import receive


async def incoming(hook:str,request:Request,db:AsyncSession=Depends(get_db)):
    org=await db.scalar(select(Organization).where(Organization.hook==hook))
    secret=credentials(org).get("secret") if org else None
    if not secret or not secrets.compare_digest(secret.encode(),request.headers.get("x-telegram-bot-api-secret-token","").encode()):
        raise HTTPException(403)
    scope(db,org.id)
    payload=await request.json()
    msg=payload.get("message") or {}
    chat=msg.get("chat") or {}
    sender=msg.get("from") or {}
    text=(msg.get("text") or "").strip()
    if not text or chat.get("type")!="private" or sender.get("is_bot") or sender.get("id")!=chat.get("id") or not isinstance(payload.get("update_id"),int):
        return {"ok":True}
    source=f"tg:{org.id}:{payload['update_id']}"
    name=" ".join(filter(None,[chat.get("first_name"),chat.get("last_name")])) or chat.get("username") or "Клиент Telegram"
    try:
        await receive(db,str(chat["id"]),name,text,source)
        await db.commit()
    except IntegrityError:
        await db.rollback()
        if not await db.scalar(select(Event.id).where(Event.source==source)):
            raise HTTPException(503,"Повторите запрос")
    return {"ok":True}
