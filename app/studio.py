"""Sales, tasks and team policy for one installation."""
from datetime import datetime, timedelta, timezone
from typing import Literal
import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import Column, Integer, String, Boolean, Text, DateTime, select
from sqlalchemy.ext.asyncio import AsyncSession
from app.config import settings
from app.database import get_db
from app.tenant import Organization, scope, credentials
from app.events import emit
from app.models import Scoped, Base, User, Order, Message, Client
from app.routers.auth import me

class Deal(Scoped, Base):
    __tablename__ = "sales"
    order_id = Column(Integer, primary_key=True, autoincrement=False)
    stage = Column(String(20), default="lead")
    owner = Column(Integer)
    changed = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class Contact(Scoped, Base):
    __tablename__ = "companies"
    client_id = Column(Integer, primary_key=True, autoincrement=False)
    company = Column(String(160), default="")

class Task(Scoped, Base):
    __tablename__ = "tasks"
    id = Column(Integer, primary_key=True)
    order_id = Column(Integer, index=True)
    title = Column(String(250))
    due = Column(DateTime)
    done = Column(Boolean, default=False)
    owner = Column(Integer)

class Member(Scoped, Base):
    __tablename__ = "members"
    id = Column(Integer, primary_key=True, autoincrement=False)
    role = Column(String(20))

class Event(Scoped, Base):
    __tablename__ = "activity"
    id = Column(Integer, primary_key=True)
    order_id = Column(Integer)
    label = Column(String(300))
    at = Column(DateTime, default=datetime.utcnow)
    source = Column(String(150), unique=True, nullable=True)

class Review(Scoped, Base):
    __tablename__ = "conversation_reviews"
    order_id = Column(Integer, primary_key=True, autoincrement=False)
    message_id = Column(Integer)
    summary = Column(Text)
    draft = Column(Text)

class Rules(Scoped, Base):
    __tablename__ = "rules"
    id = Column(Integer, primary_key=True)
    follow = Column(Boolean, default=True)
    notify = Column(Boolean, default=False)
    qualify = Column(Boolean, default=True)

async def access(user=Depends(me), db: AsyncSession=Depends(get_db)):
    scope(db,user["organization_id"])
    org=await db.get(Organization,db.info["org"])
    entry = await db.get(Member, user["id"])
    role = "admin" if user["id"] == org.owner else entry.role if entry else "pending"
    if role not in ("admin","manager"):
        raise HTTPException(403, "Ожидается доступ администратора")
    db.info["actor"]=user["id"]
    return {**user, "role": role}

async def admin(user=Depends(access)):
    if user["role"] != "admin":
        raise HTTPException(403)
    return user

router = APIRouter(prefix="/orders/studio", dependencies=[Depends(access)])

async def rules(db):
    return await db.get(Rules, db.info["org"]) or Rules(id=db.info["org"], follow=True, notify=False, qualify=True)

from app.gateway import generate, Document, Run
from app.events import Outbox
from app.tenant import digest, store
import secrets

async def order_for(db, key):
    order=await db.get(Order,key)
    if not order:
        raise HTTPException(404)
    return order

@router.get("")
async def overview(user=Depends(access),db:AsyncSession=Depends(get_db)):
    async def rows(cls):
        return (await db.scalars(select(cls))).all()
    org=await db.get(Organization,db.info["org"])
    cfg=credentials(org)
    from app.crm import Link, Lead
    roles={m.id:m.role for m in await rows(Member)}
    team=[]
    for u in await rows(User):
        role="admin" if u.id==org.owner else roles.get(u.id,"pending")
        if role!="pending" or user["role"]=="admin":
            team.append(dict(id=u.id,name=u.name or u.email,role=role,
                             email=u.email if user["role"]=="admin" else ""))
    policy=await rules(db)
    active_links=[x.uid for x in await rows(Link) if x.chat]
    docs=[dict(id=d.id,title=d.title,body=d.body) for d in await rows(Document)]
    return dict(connected=user["id"] in active_links,leads=await rows(Lead),documents=docs,
        auto=bool(cfg.get("auto")),auto_allowed=settings.AI_AUTO_ANALYSIS,limit=org.ai_limit,
        model=cfg.get("model",""),backup_model=cfg.get("backup_model",""),
        audit=[dict(topic=e.topic,state=e.state,at=e.created,id=e.id,actor=e.payload.get("actor"),key=e.payload.get("key"))
               for e in (await db.scalars(select(Outbox).order_by(Outbox.id.desc()).limit(40))).all()] if user["role"]=="admin" else [],
        organization=org.name,owner_id=org.owner,hook=org.hook if user["role"]=="admin" else None,team=team,role=user["role"],deals=await rows(Deal),contacts=await rows(Contact),
        tasks=await rows(Task), events=(await db.scalars(select(Event).order_by(Event.id.desc()).limit(40))).all(),
        rules=dict(follow=policy.follow,notify=policy.notify,qualify=policy.qualify),
        ai=bool(settings.AI_BASE_URL and cfg.get("model")),telegram=bool(cfg.get("bot") and cfg.get("secret")),
        manager=bool(active_links))

class Policy(BaseModel):
    follow:bool
    notify:bool
    qualify:bool

@router.put("/rules",dependencies=[Depends(admin)])
async def save_rules(data:Policy, db:AsyncSession=Depends(get_db)):
    emit(db,"automation.changed")
    await db.merge(Rules(id=db.info["org"],**data.model_dump()))
    await db.commit()
    return data

class Role(BaseModel):
    role:Literal["manager","pending","admin"]

@router.put("/team/{uid}",dependencies=[Depends(admin)])
async def permission(uid:int,data:Role,db:AsyncSession=Depends(get_db),user=Depends(admin)):
    if uid in ((await db.get(Organization,db.info["org"])).owner,user["id"]) or not await db.get(User,uid):
        raise HTTPException(400)
    await db.merge(Member(id=uid,role=data.role))
    emit(db,"role.changed",actor=user["id"],uid=uid,role=data.role)
    await db.commit()
    return data

class Stage(BaseModel):
    stage:Literal["lead","qualified","offer","won","lost"]
    owner:int|None=None

async def valid_owner(db,uid):
    if uid is None or uid==(await db.get(Organization,db.info["org"])).owner:
        return
    m=await db.get(Member,uid)
    if not m or m.role not in ("manager","admin"):
        raise HTTPException(422)

@router.put("/deal/{key}")
async def stage(key:int,data:Stage,db:AsyncSession=Depends(get_db),user=Depends(access)):
    await change_stage(db,key,data,user["id"])
    await db.commit()
    return data


async def change_stage(db,key,data,actor):
    await order_for(db,key)
    await valid_owner(db,data.owner)
    deal=await db.get(Deal,key) or Deal(order_id=key)
    if deal.stage!=data.stage and data.stage=="offer" and (await rules(db)).follow:
        emit(db,"task.created",key=key,actor=actor)
        db.add(Task(order_id=key,title="Уточнить решение по предложению",owner=data.owner,due=datetime.utcnow()+timedelta(days=1)))
    deal.stage,deal.owner=data.stage,data.owner
    db.add(deal)
    label=dict(lead="Заявка",qualified="Квалификация",offer="Предложение",won="Выиграно",lost="Отказ")[data.stage]
    db.add(Event(order_id=key,label="Сделка · "+label))
    emit(db,"deal.stage_changed",key=key,actor=actor,stage=data.stage)

class Profile(BaseModel):
    company:str=Field(max_length=160)
    phone:str=Field(max_length=30)
    name:str=Field(min_length=1,max_length=150)

@router.put("/contact/{key}")
async def contact(key:int,data:Profile,db:AsyncSession=Depends(get_db)):
    order=await order_for(db,key)
    client=await db.get(Client,order.client_id)
    emit(db,"contact.updated",key=key)
    client.name,client.phone=data.name,data.phone
    await db.merge(Contact(client_id=client.id,company=data.company))
    await db.commit()
    return data

class Todo(BaseModel):
    order_id:int
    title:str=Field(min_length=1,max_length=250)
    owner:int|None=None
    due:datetime

@router.post("/tasks")
async def add_task(data:Todo,db:AsyncSession=Depends(get_db)):
    await order_for(db,data.order_id)
    await valid_owner(db,data.owner)
    if not data.due.tzinfo:
        raise HTTPException(422)
    data.due=data.due.astimezone(timezone.utc).replace(tzinfo=None)
    task=Task(**data.model_dump())
    db.add(task)
    emit(db,"task.created",key=data.order_id)
    db.add(Event(order_id=data.order_id,label="Задача · "+data.title))
    await db.commit()
    return task

class Done(BaseModel):
    done:bool

@router.put("/tasks/{key}")
async def finish(key:int,data:Done,db:AsyncSession=Depends(get_db)):
    task=await db.get(Task,key)
    if not task:
        raise HTTPException(404)
    emit(db,"task.updated",key=task.order_id,task=key,done=data.done)
    task.done=data.done
    await db.commit()
    return task

class Ask(BaseModel):
    question:str=Field(max_length=1600,min_length=1)

@router.get("/review/{key}")
async def review(key:int,db:AsyncSession=Depends(get_db)):
    await order_for(db,key)
    return await db.get(Review,key)

@router.post("/ask/{key}")
async def ask(key:int,data:Ask,db:AsyncSession=Depends(get_db)):
    order=await order_for(db,key)
    client=await db.get(Client,order.client_id)
    deal=await db.get(Deal,key)
    messages=(await db.scalars(select(Message).where(Message.client_id==client.id).order_by(Message.id.desc()).limit(25))).all()
    context=f"{client.name}, {order.items_description}, {order.total_amount} ₽, этап {deal.stage if deal else 'lead'}, доставка {order.status.value}\n"
    context+="\n".join(m.direction+": "+m.text[:450] for m in reversed(messages))
    return {"text":await generate(db,data.question,context,"analyst" if "анализ" in data.question.lower() else "manager")}

