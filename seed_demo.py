"""
Заполнение демо-данными: клиенты с разными каналами, заказы во всех 5 статусах,
эскалации на менеджера и история переписки.

Запуск:  python seed_demo.py ORGANIZATION_ID
"""
import asyncio

from app.tenant import Organization,scope
from app.database import engine, async_session_maker
from app.models import Base
from app.models import Client, Order, Message, OrderStatus, ChannelType


CLIENTS = [
    dict(name="Анна Смирнова", phone="+7 916 123-45-67", telegram_chat_id="100200301"),
    dict(name="Дмитрий Козлов", phone="+7 903 765-43-21", instagram_igsid="ig_7788112"),
    dict(name="Мария Иванова", phone="+7 925 555-11-22", whatsapp_wa_id="79255551122"),
    dict(name="Сергей Петров", phone="+7 911 222-33-44", telegram_chat_id="100200302"),
    dict(name="Ольга Кузнецова", phone="+7 926 888-77-66", instagram_igsid="ig_7788113"),
    dict(name="Иван Соколов", phone="+7 921 444-55-66", whatsapp_wa_id="79214445566"),
]

ORDERS = [
    dict(client=0, status=OrderStatus.NEW, items="Кроссовки Nike Air, размер 42", amount=8990,
         ai=True, esc=False),
    dict(client=1, status=OrderStatus.NEW, items="Платье летнее, хлопок", amount=4590,
         ai=True, esc=True, reason="Клиент спрашивает про обмен товара — нужен менеджер"),
    dict(client=2, status=OrderStatus.PROCESSING, items="Наушники Sony WH-1000XM5", amount=27990,
         ai=False, esc=False, address="Москва, ул. Ленина, 5, кв. 12"),
    dict(client=3, status=OrderStatus.READY_TO_SHIP, items="Рюкзак Xiaomi 20L + термокружка", amount=3990,
         ai=True, esc=False, address="СПб, Невский пр., 100, оф. 4"),
    dict(client=4, status=OrderStatus.SHIPPED, items="Куртка зимняя, размер M", amount=12400,
         ai=True, esc=False, address="Казань, ул. Баумана, 7", tracking="RU123456789"),
    dict(client=5, status=OrderStatus.DELIVERED, items="Плед флисовый 150х200", amount=2190,
         ai=False, esc=False, address="Екатеринбург, ул. Мира, 33", tracking="RU987654321"),
]

MESSAGES = [
    # (client index, channel, direction, text)
    (0, ChannelType.TELEGRAM, "in", "Здравствуйте! Есть ли кроссовки Nike Air 42 размера?"),
    (0, ChannelType.TELEGRAM, "out", "Добрый день! Да, есть в наличии. Оформить заказ?"),
    (0, ChannelType.TELEGRAM, "in", "Да, оформляйте, самовывоз."),
    (1, ChannelType.INSTAGRAM, "in", "Здравствуйте, а можно поменять размер платья?"),
    (1, ChannelType.INSTAGRAM, "out", "Сейчас уточню у менеджера, минуту."),
    (2, ChannelType.WHATSAPP, "in", "Нужны наушники Sony XM5, доставка в Москву"),
    (2, ChannelType.WHATSAPP, "out", "Приняли заказ, доставим завтра к 18:00."),
    (3, ChannelType.TELEGRAM, "in", "Когда отправите рюкзак и кружку?"),
    (3, ChannelType.TELEGRAM, "out", "Сегодня-завтра передадим в доставку."),
    (4, ChannelType.INSTAGRAM, "in", "Трек-номер подскажите, пожалуйста"),
    (4, ChannelType.INSTAGRAM, "out", "Ваш трек: RU123456789"),
    (5, ChannelType.WHATSAPP, "in", "Плед получила, спасибо огромное!"),
    (5, ChannelType.WHATSAPP, "out", "Рады, что всё понравилось! Будем ждать снова."),
]


async def main():
    async with engine.begin() as conn:

        await conn.run_sync(Base.metadata.create_all)

    async with async_session_maker() as db:
        from sqlalchemy import select
        import sys
        org=await db.get(Organization,int(sys.argv[1]))
        if not org:
            raise ValueError("Unknown organization")
        scope(db,org.id)
        if await db.scalar(select(Client.id).limit(1)):
            raise ValueError("Only an empty organization can be seeded")
        clients = []
        for data in CLIENTS:
            c = Client(**data)
            db.add(c)
            clients.append(c)
        await db.flush()

        for o in ORDERS:
            order = Order(
                client_id=clients[o["client"]].id,
                status=o["status"],
                items_description=o["items"],
                total_amount=o["amount"],
                is_ai_active=o["ai"],
                needs_manager_attention=o["esc"],
                escalation_reason=o.get("reason"),
                delivery_address=o.get("address"),
                tracking_number=o.get("tracking"),
            )
            db.add(order)

        for idx, channel, direction, text in MESSAGES:
            db.add(Message(client_id=clients[idx].id, channel=channel, direction=direction, text=text))

        await db.commit()

    await engine.dispose()
    print(f"✓ Демо-данные созданы: {len(CLIENTS)} клиентов, {len(ORDERS)} заказов, {len(MESSAGES)} сообщений")


if __name__ == "__main__":
    asyncio.run(main())
