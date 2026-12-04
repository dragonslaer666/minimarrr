from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import delete
from app.tenant import Organization, credentials
from app.events import emit
from app.studio import Deal, Task, Event, Review
from sqlalchemy.orm import selectinload
from app.database import get_db
from app.models import Order, Client, Message, OrderStatus, ChannelType
from app.schemas import OrderCreate, OrderUpdateStatus, EscalationRequest, MessageSend
from app.services.senders import send_message_to_channel

router = APIRouter(prefix="/orders", tags=["Orders & Kanban"])


def _client_channel(client: Client | None) -> str | None:
    """Определяем канал клиента по заполненному идентификатору."""
    if client is None:
        return None
    if client.telegram_chat_id:
        return ChannelType.TELEGRAM.value
    if client.instagram_igsid:
        return ChannelType.INSTAGRAM.value
    if client.whatsapp_wa_id:
        return ChannelType.WHATSAPP.value
    return None


def serialize_order(order: Order) -> dict:
    """ORM-объект -> dict с полями, которые ожидает фронтенд (client_name, channel)."""
    client = order.client
    return {
        "id": order.id,
        "client_id": order.client_id,
        "phone": client.phone if client else "",
        "client_name": (client.name if client else None) or "Новый клиент",
        "channel": _client_channel(client) or "web",
        "status": order.status.value if isinstance(order.status, OrderStatus) else order.status,
        "items_description": order.items_description,
        "total_amount": float(order.total_amount) if order.total_amount is not None else 0,
        "delivery_address": order.delivery_address,
        "tracking_number": order.tracking_number,
        "is_ai_active": order.is_ai_active,
        "needs_manager_attention": order.needs_manager_attention,
        "escalation_reason": order.escalation_reason,
        "created_at": order.created_at.isoformat() if order.created_at else None,
        "updated_at": order.updated_at.isoformat() if order.updated_at else None,
    }


@router.post("/", status_code=201)
async def create_order(data: OrderCreate, db: AsyncSession = Depends(get_db)):
    order = Order(client=Client(name=data.client_name), is_ai_active=False,
                  **data.model_dump(exclude={"client_name"}))
    db.add(order)
    await db.flush()
    db.add(Deal(order_id=order.id,stage="lead"))
    emit(db,"deal.created",key=order.id)
    await db.commit()
    return serialize_order(order)


@router.get("/")
async def get_all_orders(db: AsyncSession = Depends(get_db)):
    """Получение всех заказов для канбан-доски (группируются на фронтенде по 5 статусам)"""
    result = await db.execute(
        select(Order).options(selectinload(Order.client)).order_by(Order.created_at.desc())
    )
    orders = result.scalars().all()
    return [serialize_order(o) for o in orders]


@router.patch("/{order_id}/status")
async def update_order_status(order_id: int, data: OrderUpdateStatus, db: AsyncSession = Depends(get_db)):
    """Перемещение карточки между столбцами канбан-доски / редактирование полей"""
    result = await db.execute(
        select(Order).options(selectinload(Order.client)).where(Order.id == order_id)
    )
    order = result.scalar_one_or_none()

    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    emit(db,"order.updated",key=order_id,fields=list(data.model_fields_set))
    if data.status is not None:
        order.status = data.status
    if data.tracking_number is not None:
        order.tracking_number = data.tracking_number
    if data.delivery_address is not None:
        order.delivery_address = data.delivery_address
    if data.items_description is not None:
        order.items_description = data.items_description
    if data.total_amount is not None:
        order.total_amount = data.total_amount
    if data.is_ai_active is not None:
        order.is_ai_active = data.is_ai_active
        if data.is_ai_active:
            order.needs_manager_attention = False

    await db.commit()
    await db.refresh(order)
    return serialize_order(order)


@router.post("/{order_id}/escalate")
async def escalate_order(order_id: int, data: EscalationRequest, db: AsyncSession = Depends(get_db)):
    """Перевод заказа на живого менеджера (отключение ИИ)"""
    result = await db.execute(select(Order).where(Order.id == order_id))
    order = result.scalar_one_or_none()

    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    order.is_ai_active = False
    order.needs_manager_attention = True
    order.escalation_reason = data.reason

    await db.commit()
    return {"status": "success", "message": "Order escalated to human manager"}


@router.post("/{order_id}/send-message")
async def manager_send_message(order_id: int, data: MessageSend, db: AsyncSession = Depends(get_db)):
    """Отправка сообщения клиенту от лица менеджера в нужный мессенджер"""
    order_res = await db.execute(select(Order).where(Order.id == order_id))
    order = order_res.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    client_res = await db.execute(select(Client).where(Client.id == order.client_id))
    client = client_res.scalar_one_or_none()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    # Определяем канал и ID получателя
    if client.telegram_chat_id:
        channel, recipient_id = ChannelType.TELEGRAM, client.telegram_chat_id
    elif client.instagram_igsid:
        channel, recipient_id = ChannelType.INSTAGRAM, client.instagram_igsid
    elif client.whatsapp_wa_id:
        channel, recipient_id = ChannelType.WHATSAPP, client.whatsapp_wa_id
    else:
        raise HTTPException(status_code=400, detail="No valid communication channel found for client")

    try:
        result = await send_message_to_channel(channel, recipient_id, data.text,credentials(await db.get(Organization,db.info["org"])))
    except Exception:
        raise HTTPException(502, "Сервис не подтвердил отправку") from None
    if result.get("status") == "skipped" or result.get("ok") is False:
        raise HTTPException(503, "Проверьте подключение канала")

    # Сохраняем исходящее сообщение в историю
    new_msg = Message(
        client_id=client.id,
        channel=channel,
        direction="out",
        text=data.text,
    )
    order.needs_manager_attention = False
    order.is_ai_active = False
    emit(db,"message.sent",key=order_id)
    db.add(new_msg)
    await db.commit()

    return {"status": "sent"}


@router.get("/{order_id}/messages")
async def get_order_messages(order_id: int, db: AsyncSession = Depends(get_db)):
    """История переписки по заказу (для окна чата)."""
    order_res = await db.execute(select(Order).where(Order.id == order_id))
    order = order_res.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    result = await db.execute(
        select(Message).where(Message.client_id == order.client_id).order_by(Message.created_at.asc())
    )
    messages = result.scalars().all()
    return [
        {
            "id": m.id,
            "channel": m.channel.value if hasattr(m.channel, "value") else m.channel,
            "direction": m.direction,
            "text": m.text,
            "created_at": m.created_at.isoformat() if m.created_at else None,
        }
        for m in messages
    ]


@router.delete("/{order_id}")
async def delete_order(order_id: int, db: AsyncSession = Depends(get_db)):
    """Удаление лида (заказа) с канбан-доски."""
    result = await db.execute(select(Order).where(Order.id == order_id))
    order = result.scalar_one_or_none()

    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    from app.crm import Lead
    emit(db,"order.deleted",key=order_id)
    for model in (Deal,Task,Review,Lead):
        await db.execute(delete(model).where(model.order_id==order_id))
    from sqlalchemy import update
    await db.execute(update(Event).where(Event.order_id==order_id).values(order_id=None))
    await db.delete(order)
    await db.commit()
    return {"status": "deleted", "id": order_id}
