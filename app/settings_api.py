import secrets
from datetime import datetime, timedelta
from fastapi import Depends, HTTPException
from pydantic import BaseModel,Field
from sqlalchemy.ext.asyncio import AsyncSession
from app.crm import Link
from app.database import get_db
from app.tenant import Organization, credentials, store, digest
from app.events import emit
from app.gateway import Document
from app.studio import router,admin,access


@router.post("/invite")
async def invite(user=Depends(admin),db:AsyncSession=Depends(get_db)):
    org=await db.get(Organization,db.info["org"])
    token=secrets.token_urlsafe(24)
    org.invite_hash=digest(token)
    org.invite_until=datetime.utcnow()+timedelta(hours=24)
    emit(db,"invite.created",actor=user["id"])
    await db.commit()
    return {"code":token}


@router.post("/link")
async def link(user=Depends(access),db:AsyncSession=Depends(get_db)):
    uid=user["id"]
    item=await db.get(Link,uid) or Link(uid=uid)
    code=secrets.token_urlsafe(16)
    item.code=digest(code)
    item.expires=datetime.utcnow()+timedelta(minutes=10)
    db.add(item)
    emit(db,"telegram.code_created",actor=uid)
    await db.commit()
    return {"code":"/link "+code}


@router.delete("/link")
async def unlink(user=Depends(access),db:AsyncSession=Depends(get_db)):
    item=await db.get(Link,user["id"])
    if item:
        await db.delete(item)
        emit(db,"telegram.disconnected",actor=user["id"])
        await db.commit()
    return {"ok":True}


class Config(BaseModel):
    bot:str=Field(default="",max_length=200)
    secret:str=Field(default="",pattern=r"^(?:[a-zA-Z0-9_-]{16,256})?$")
    api_key:str=Field(default="",max_length=1000)
    model:str=Field(default="",max_length=160)
    backup_key:str=Field(default="",max_length=1000)
    backup_model:str=Field(default="",max_length=160)
    limit:int=Field(ge=0,le=100000)
    auto:bool=False
    disconnect:bool=False


@router.put("/config")
async def configure(data:Config,user=Depends(admin),db:AsyncSession=Depends(get_db)):
    org=await db.get(Organization,db.info["org"])
    cfg=credentials(org)
    values=data.model_dump(exclude={"limit","disconnect"})
    for k,v in values.items():
        if v or k in ("model","backup_model","auto"):
            cfg[k]=v
    if data.disconnect:
        cfg={}
        org.hook=secrets.token_urlsafe(24)
    org.ai_limit=data.limit
    store(org,cfg)
    emit(db,"settings.changed",actor=user["id"])
    await db.commit()
    return {"ok":True}


class Note(BaseModel):
    title:str=Field(min_length=1,max_length=160)
    body:str=Field(min_length=1,max_length=12000)


@router.post("/documents")
async def add(data:Note,user=Depends(admin),db:AsyncSession=Depends(get_db)):
    db.add(Document(**data.model_dump()))
    emit(db,"knowledge.created",actor=user["id"])
    await db.commit()
    return {"ok":True}


@router.delete("/documents/{key}")
async def remove(key:int,user=Depends(admin),db:AsyncSession=Depends(get_db)):
    doc=await db.get(Document,key)
    if not doc:
        raise HTTPException(404)
    await db.delete(doc)
    emit(db,"knowledge.removed",actor=user["id"],key=key)
    await db.commit()
    return {"ok":True}
