"""Domain handlers shared by the webhook, the event worker and the API."""
from datetime import datetime,timedelta
import re
from sqlalchemy import select,Column,Integer,String,DateTime,UniqueConstraint,update,func
from fastapi import HTTPException
from app.models import Base,Scoped,Client,Order,Message,ChannelType,OrderStatus,User
from app.studio import Deal,Event,Task,Member,Review,rules,Stage,change_stage
from app.tenant import scope,Organization,digest,credentials
from app.events import emit,deliver
from app.database import async_session_maker
from app.gateway import generate
from app.config import settings


class Link(Scoped,Base):
    __tablename__="telegram_accounts"
    __table_args__=(UniqueConstraint("organization_id","chat"),)
    uid=Column(Integer,primary_key=True,autoincrement=False)
    chat=Column(String(50))
    code=Column(String(64))
    expires=Column(DateTime)


class Lead(Scoped,Base):
    __tablename__="leads"
    order_id=Column(Integer,primary_key=True,autoincrement=False)
    category=Column(String(40))
    need=Column(String(300))
    origin=Column(String(30),default="rules")


async def staff_role(db,uid):
    org=await db.get(Organization,db.info["org"])
    if uid==org.owner:
        return "admin"
    m=await db.get(Member,uid)
    return m.role if m and m.role in ("manager","admin") else None


async def assign(db):
    users=(await db.scalars(select(User).order_by(User.id))).all()
    eligible=[u.id for u in users if await staff_role(db,u.id)]
    connected=set((await db.scalars(select(Link.uid).where(Link.chat.is_not(None)))).all())
    managers=set((await db.scalars(select(Member.id).where(Member.role=="manager"))).all())
    pool=[i for i in eligible if i in connected and i in managers] or [i for i in eligible if i in connected] or [i for i in eligible if i in managers] or eligible
    load=dict((await db.execute(select(Deal.owner,func.count(Deal.order_id)).where(Deal.stage.notin_(["won","lost"])).group_by(Deal.owner))).all())
    return min(pool,key=lambda uid:(load.get(uid,0),uid),default=None)


async def notify_manager(org,key,owner,reason):
    async with async_session_maker() as db:
        scope(db,org)
        deal=await db.get(Deal,key)
        if not deal or not deal.owner or not (await rules(db)).notify:
            return
        link=await db.get(Link,deal.owner)
        if not link or not link.chat or not await staff_role(db,deal.owner):
            return
        await deliver(org,link.chat,f"{reason} · №{key}\n/deal {key}")


async def command(db,chat,text):
    cmd,*args=text.split()
    cmd=cmd.split("@")[0].lower()
    if cmd=="/link":
        code=digest(args[0]) if args else ""
        link=await db.scalar(select(Link).where(Link.code==code,Link.expires>datetime.utcnow()).with_for_update())
        if not link or not await staff_role(db,link.uid):
            return None,"Код недействителен. Получите новый в CRM."
        old=await db.scalar(select(Link).where(Link.chat==chat))
        if old and old.uid!=link.uid:
            return None,"Чат уже привязан. Сначала выполните /unlink."
        used=await db.execute(update(Link).where(Link.uid==link.uid,Link.code==code).values(chat=chat,code=None,expires=None))
        return (link.uid,"Готово. Команды — /help") if used.rowcount else (None,"Код уже использован.")
    link=await db.scalar(select(Link).where(Link.chat==chat))
    if not link:
        return None
    uid=link.uid
    if cmd=="/unlink":
        link.chat=link.code=None
        return None,"Привязка удалена."
    if not await staff_role(db,uid):
        return None,"Доступ закрыт."
    if cmd=="/tasks":
        rows=(await db.scalars(select(Task).where(Task.owner==uid,Task.done.is_(False)).order_by(Task.due).limit(15))).all()
        return uid,"\n".join(f"№{t.id} · {t.title} · {t.due:%d.%m %H:%M} UTC" for t in rows) or "Нет открытых задач."
    if cmd=="/deals":
        rows=(await db.scalars(select(Deal).where(Deal.owner==uid,Deal.stage.notin_(["won","lost"])).order_by(Deal.changed.desc()).limit(15))).all()
        return uid,"\n".join(f"№{d.order_id} · {d.stage}" for d in rows) or "Нет открытых сделок."
    if cmd not in ("/deal","/stage","/done"):
        return uid,"/deals — мои сделки\n/deal 42 — карточка\n/stage 42 offer — этап (lead, qualified, offer)\n/tasks — мои задачи\n/done 5 — завершить задачу\n/unlink — отключить чат"
    if not args or not re.fullmatch(r"[0-9]{1,9}",args[0]):
        return uid,"Укажите номер. Примеры — /help"
    key=int(args[0])
    if cmd=="/done":
        task=await db.get(Task,key)
        if not task or task.owner!=uid:
            return uid,"Задача недоступна."
        task.done=True
        emit(db,"task.completed",key=task.order_id,actor=uid,task=key)
        return uid,"Задача выполнена."
    deal=await db.get(Deal,key)
    if not deal or deal.owner!=uid:
        return uid,"Сделка недоступна."
    if cmd=="/deal":
        order=await db.get(Order,key)
        lead=await db.get(Lead,key)
        return uid,f"№{key} · {deal.stage} · {order.total_amount} ₽\n"+(lead.need if lead else order.items_description or "Без описания")[:300]
    if len(args)!=2 or args[1] not in ("lead","qualified","offer") or deal.stage in ("won","lost"):
        return uid,"Закрытие и повторное открытие доступны только в CRM."
    await change_stage(db,key,Stage(stage=args[1],owner=uid),uid)
    return uid,"Этап обновлён."


async def receive(db,chat,name,text,source):
    if await db.scalar(select(Event.id).where(Event.source==source)):
        return
    reply=await command(db,chat,text)
    if reply:
        uid,answer=reply
        db.add(Event(source=source,label="Команда Telegram"))
        emit(db,"bot.reply",chat=chat,uid=uid,text=answer)
        return
    if text.startswith("/"):
        db.add(Event(source=source,label="Запуск бота"))
        emit(db,"bot.reply",chat=chat,text="Здравствуйте! Напишите ваш вопрос. Для подключения сотрудника используйте код из CRM.")
        return
    policy=await rules(db)
    client=await db.scalar(select(Client).where(Client.telegram_chat_id==chat).with_for_update())
    if not client:
        client=Client(name=name[:150],telegram_chat_id=chat)
        db.add(client)
        await db.flush()
    order=await db.scalar(select(Order).outerjoin(Deal,Order.id==Deal.order_id).where(
        Order.client_id==client.id,Order.status!=OrderStatus.DELIVERED,
        (Deal.stage.is_(None)) | Deal.stage.notin_(["lost","won"])).order_by(Order.id.desc()).limit(1))
    new=order is None
    if new:
        order=Order(client_id=client.id,items_description=text[:240],is_ai_active=policy.qualify)
        db.add(order)
        await db.flush()
        emit(db,"lead.created",key=order.id)
        emit(db,"deal.created",key=order.id)
    deal=await db.get(Deal,order.id) or Deal(order_id=order.id,stage="lead")
    if not deal.owner or not await staff_role(db,deal.owner):
        deal.owner=await assign(db)
    hot=bool(re.search(r"готов.{0,12}(купить|оплатить)|как оплатить|оформляем|беру\b|менеджер|оператор|срочно",text,re.I))
    category="поддержка" if re.search("возврат|сломал|ошибк|проблем",text,re.I) else "продажи" if hot or re.search("цен|тариф|купить|стоим",text,re.I) else "прочее"
    handoff=hot or not order.is_ai_active or not policy.qualify
    if policy.qualify and hot and deal.stage=="lead":
        deal.stage="qualified"
        emit(db,"deal.stage_changed",key=order.id,stage=deal.stage)
    db.add(deal)
    if handoff:
        order.needs_manager_attention=True
        order.is_ai_active=False
        order.escalation_reason="Нужен ответ менеджера"
        emit(db,"ai.handoff_requested",key=order.id)
    msg=Message(client_id=client.id,channel=ChannelType.TELEGRAM,direction="in",text=text,external_msg_id=source)
    db.add(msg)
    db.add(Event(order_id=order.id,label="Telegram · "+("новая заявка" if new else "сообщение"),source=source))
    await db.flush()
    await db.merge(Lead(order_id=order.id,category=category,need=text[:300],origin="rules"))
    if new or handoff:
        title="Ответить в Telegram" if handoff else "Уточнить потребности клиента"
        existing=await db.scalar(select(Task.id).where(Task.order_id==order.id,Task.title==title,Task.done.is_(False)))
        if not existing:
            db.add(Task(order_id=order.id,title=title,owner=deal.owner,due=datetime.utcnow()+timedelta(minutes=15 if handoff else 60)))
            emit(db,"task.created",key=order.id)
        if policy.notify and deal.owner:
            emit(db,"manager.notify",key=order.id,owner=deal.owner,reason="Новая заявка" if new else "Нужен ответ")
    cfg=credentials(await db.get(Organization,db.info["org"]))
    auto=bool(settings.AI_AUTO_ANALYSIS and cfg.get("auto") and cfg.get("model") and settings.AI_BASE_URL and policy.qualify and (new or order.is_ai_active))
    emit(db,"message.received",key=order.id,message_id=msg.id,analyze=auto)


async def analyze(org,key,message_id,token):
    async with async_session_maker() as db:
        scope(db,org)
        source="analysis:"+token
        if await db.scalar(select(Event.id).where(Event.source==source)):
            return
        order=await db.get(Order,key)
        if not order or not credentials(await db.get(Organization,org)).get("auto"):
            return
        recent=(await db.scalars(select(Message).where(Message.client_id==order.client_id).order_by(Message.id.desc()).limit(12))).all()
        if not recent or recent[0].id!=message_id:
            return
        lead=await db.get(Lead,key)
        if not lead:
            return
        agent="support" if lead.category=="поддержка" else "sales"
        prompt=("Разбери обращение в поддержку. " if agent=="support" else "Квалифицируй заявку. ")+(
            'Верни JSON с полями category (продажи, поддержка или прочее), need (потребность до 300 символов), '
            'summary (интерес и возражения), draft (ответ по базе знаний или уточняющий вопрос), hot (boolean, готовность купить).')
        try:
            result=await generate(db,prompt,"\n".join(m.direction+": "+m.text[:800] for m in reversed(recent)),agent,True)
        except HTTPException as e:
            if e.status_code==429:
                return
            raise
        order=await db.get(Order,key,with_for_update=True,populate_existing=True)
        if not order or await db.scalar(select(Message.id).where(Message.client_id==order.client_id).order_by(Message.id.desc()).limit(1))!=message_id:
            return
        if not (await rules(db)).qualify:
            return
        lead.category,lead.need,lead.origin=result.category,result.need,"ai"
        await db.merge(Review(order_id=key,message_id=message_id,summary=result.summary,draft=result.draft))
        db.add(Event(order_id=key,label="ИИ · "+result.category,source=source))
        emit(db,"message.analyzed",key=key,message_id=message_id)
        if result.hot and order.is_ai_active:
            order.needs_manager_attention=True
            order.is_ai_active=False
            order.escalation_reason="ИИ рекомендует связаться с клиентом"
            deal=await db.get(Deal,key)
            if deal and deal.stage=="lead":
                await change_stage(db,key,Stage(stage="qualified",owner=deal.owner),None)
            db.add(Task(order_id=key,title="Связаться с клиентом",due=datetime.utcnow()+timedelta(minutes=15),owner=deal.owner if deal else None))
            emit(db,"task.created",key=key)
            emit(db,"ai.handoff_requested",key=key)
            if deal and deal.owner and (await rules(db)).notify:
                emit(db,"manager.notify",key=key,owner=deal.owner,reason="ИИ рекомендует ответить")
        await db.commit()
