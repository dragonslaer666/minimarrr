"""Durable event journal and leased transactional outbox."""
import asyncio
import logging
from datetime import datetime, timedelta
from uuid import uuid4
from sqlalchemy import Column, Integer, String, DateTime, JSON, select, update
from app.tenant import scope
from app.models import Scoped, Base, ChannelType
from app.database import async_session_maker
from app.services.senders import send_message_to_channel

log = logging.getLogger(__name__)


class Outbox(Scoped, Base):
    __tablename__ = "outbox"
    id = Column(Integer, primary_key=True)
    token = Column(String(180), unique=True, nullable=False)
    topic = Column(String(80), nullable=False)
    payload = Column(JSON, nullable=False)
    attempts = Column(Integer, default=0)
    available = Column(DateTime, default=datetime.utcnow, index=True)
    lease = Column(String(36))
    state = Column(String(12), default="pending", index=True)
    created = Column(DateTime, default=datetime.utcnow)


def emit(db, topic, token=None, **payload):
    payload.setdefault("actor",db.info.get("actor"))
    db.add(Outbox(topic=topic, token=token or uuid4().hex, payload=payload))


async def dispatch(topic, data, token, org):
    from app.crm import analyze, notify_manager, staff_role, Link
    if topic == "message.received" and data.get("analyze"):
        await analyze(org,data["key"], data["message_id"], token)
    elif topic == "manager.notify":
        await notify_manager(org,data["key"], data["owner"], data["reason"])
    elif topic == "bot.reply":
        if data.get("uid"):
            async with async_session_maker() as db:
                scope(db,org)
                link = await db.get(Link, data["uid"])
                if not link or link.chat != data["chat"] or not await staff_role(db, link.uid):
                    return
        await deliver(org,data["chat"], data["text"])


async def deliver(org,chat, text):
    from app.tenant import Organization, credentials
    async with async_session_maker() as db:
        cfg=credentials(await db.get(Organization,org))
    result = await send_message_to_channel(ChannelType.TELEGRAM, chat, text[:4000],cfg)
    if result.get("ok") is not True:
        raise RuntimeError("Bot did not confirm delivery")


async def process_one():
    now = datetime.utcnow()
    ready = (Outbox.state == "pending") & (Outbox.available <= now)
    lease = uuid4().hex
    async with async_session_maker() as db:
        job = await db.scalar(select(Outbox).where(ready).order_by(Outbox.id).limit(1))
        if not job:
            return False
        claimed = await db.execute(update(Outbox).where(Outbox.id == job.id, ready)
            .values(lease=lease, available=now+timedelta(minutes=4))
            .execution_options(synchronize_session=False))
        if not claimed.rowcount:
            return False
        await db.commit()
    count = job.attempts+1
    try:
        await dispatch(job.topic, job.payload, job.token,job.organization_id)
        state = "done"
    except Exception as exc:
        state = "failed" if count >= 7 else "pending"
        log.warning("Outbox %s %s attempt %s: %s", job.id, job.topic, count, type(exc).__name__)
    async with async_session_maker() as db:
        values = dict(state=state, attempts=count, lease=None,
                      available=datetime.utcnow()+timedelta(seconds=min(600,2**count)))
        if state=="done" and job.topic=="bot.reply":
            values["payload"]={}
        await db.execute(update(Outbox).where(Outbox.id==job.id, Outbox.lease==lease).values(**values))
        await db.commit()
    return True


from sqlalchemy import event
from sqlalchemy.orm import Session
wake=asyncio.Event()

@event.listens_for(Session,"after_commit")
def signal_commit(session):
    if session.info.get("org"):
        wake.set()

async def worker():
    while True:
        try:
            wake.clear()
            if not await process_one():
                async with async_session_maker() as db:
                    due=await db.scalar(select(Outbox.available).where(Outbox.state=="pending").order_by(Outbox.available).limit(1))
                delay=max(1,(due-datetime.utcnow()).total_seconds()) if due else 3600
                try:
                    await asyncio.wait_for(wake.wait(),timeout=delay)
                except asyncio.TimeoutError:
                    pass
        except Exception as exc:
            log.error("Queue unavailable: %s", type(exc).__name__)
            await asyncio.sleep(5)
