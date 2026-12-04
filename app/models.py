import enum
from datetime import datetime
from sqlalchemy import UniqueConstraint, Column, Integer, String, Text, DateTime, ForeignKey, Enum, Numeric, Boolean
from sqlalchemy.orm import relationship, declarative_base

Base = declarative_base()


class Scoped:
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False, index=True)


class OrderStatus(str, enum.Enum):
    NEW = "new"  # 1. Необработанные заказы
    PROCESSING = "processing"  # 2. Обрабатываются
    READY_TO_SHIP = "ready_to_ship"  # 3. Готов к отправке
    SHIPPED = "shipped"  # 4. Отправлено
    DELIVERED = "delivered"  # 5. Доставлено


class ChannelType(str, enum.Enum):
    TELEGRAM = "telegram"
    INSTAGRAM = "instagram"
    WHATSAPP = "whatsapp"


class Client(Scoped, Base):
    __tablename__ = "clients"
    __table_args__ = (UniqueConstraint("organization_id","telegram_chat_id"),)

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=True)
    phone = Column(String(30), nullable=True, index=True)

    telegram_chat_id = Column(String(100), unique=False, nullable=True, index=True)
    instagram_igsid = Column(String(100), unique=True, nullable=True, index=True)
    whatsapp_wa_id = Column(String(100), unique=True, nullable=True, index=True)

    orders = relationship("Order", back_populates="client")
    messages = relationship("Message", back_populates="client")


class Order(Scoped, Base):
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True, index=True)
    client_id = Column(Integer, ForeignKey("clients.id"), nullable=False)
    status = Column(Enum(OrderStatus), default=OrderStatus.NEW, nullable=False, index=True)

    items_description = Column(Text, nullable=True)
    total_amount = Column(Numeric(10, 2), default=0)
    delivery_address = Column(Text, nullable=True)
    tracking_number = Column(String(100), nullable=True)

    # Поля для ИИ-агента и эскалации на менеджера
    is_ai_active = Column(Boolean, default=True, nullable=False)
    needs_manager_attention = Column(Boolean, default=False, nullable=False)
    escalation_reason = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    client = relationship("Client", back_populates="orders")


class Message(Scoped, Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True)
    client_id = Column(Integer, ForeignKey("clients.id"), nullable=False)
    channel = Column(Enum(ChannelType), nullable=False)
    direction = Column(String(10), nullable=False)  # "in" или "out"
    text = Column(Text, nullable=False)
    external_msg_id = Column(String(200), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    client = relationship("Client", back_populates="messages")

class User(Scoped, Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    name = Column(String(150), nullable=True)
    password_hash = Column(String(255), nullable=True)  # только для email-регистрации

    # OAuth
    provider = Column(String(20), default="email", nullable=False)  # email | google | vk
    provider_id = Column(String(100), nullable=True, index=True)
    avatar_url = Column(String(500), nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
