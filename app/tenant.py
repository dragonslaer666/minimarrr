from datetime import datetime, timedelta
import hashlib
import secrets
from sqlalchemy import Column, Integer, String, DateTime, Text, event, select, update
from sqlalchemy.orm import Session, with_loader_criteria
from cryptography.fernet import Fernet
from fastapi import HTTPException
from app.models import Base, Scoped
from app.config import settings


class Organization(Base):
    __tablename__ = "organizations"
    id = Column(Integer, primary_key=True)
    name = Column(String(160), nullable=False)
    owner = Column(Integer, unique=True)
    hook = Column(String(64), unique=True, default=lambda:secrets.token_urlsafe(24))
    credentials = Column(Text)
    ai_limit = Column(Integer, default=500)
    invite_hash = Column(String(64), unique=True)
    invite_until = Column(DateTime)


def scope(db, org):
    if not org or db.info.get("org",org)!=org:
        raise HTTPException(403)
    db.info["org"]=org


@event.listens_for(Session, "do_orm_execute")
def restrict(statement):
    org=statement.session.info.get("org")
    if org and (statement.is_select or statement.is_update or statement.is_delete):
        statement.statement=statement.statement.options(
            with_loader_criteria(Scoped,lambda row: row.organization_id==org,include_aliases=True))


@event.listens_for(Session,"before_flush")
def stamp(session,ctx,instances):
    org=session.info.get("org")
    for row in session.new | session.dirty | session.deleted:
        if isinstance(row,Scoped):
            if org and row.organization_id not in (org,None):
                raise HTTPException(403)
            if org:
                row.organization_id=org
            elif not row.organization_id:
                raise RuntimeError("Missing organization context")


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


async def register_user(db,user,name=None,invite=None):
    if invite:
        code=digest(invite.strip())
        org=await db.scalar(select(Organization).where(Organization.invite_hash==code))
        if not org:
            raise HTTPException(400,"Недействительное приглашение")
        changed=await db.execute(update(Organization).where(Organization.id==org.id,
            Organization.invite_hash==code,Organization.invite_until>datetime.utcnow())
            .values(invite_hash=None,invite_until=None).execution_options(synchronize_session=False))
        if not changed.rowcount:
            raise HTTPException(400,"Приглашение истекло")
    else:
        org=Organization(name=((name or "").strip() or user.name or "Моя компания")[:160])
        db.add(org)
        await db.flush()
    user.organization_id=org.id
    db.add(user)
    await db.flush()
    if not invite:
        org.owner=user.id
    await db.commit()
    await db.refresh(user)


def cipher():
    if not settings.CREDENTIAL_KEY:
        raise HTTPException(503,"Задайте CREDENTIAL_KEY на сервере")
    return Fernet(settings.CREDENTIAL_KEY.encode())


def credentials(org):
    import json
    if not org.credentials:
        return {}
    data=json.loads(cipher().decrypt(org.credentials.encode()))
    if data.pop("org")!=org.id:
        raise HTTPException(403)
    return data


def store(org,values):
    import json
    org.credentials=cipher().encrypt(json.dumps({**values,"org":org.id}).encode()).decode()

