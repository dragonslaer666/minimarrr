from pydantic import BaseModel, Field, ConfigDict
from typing import Optional
from app.models import OrderStatus, ChannelType

class OrderUpdateStatus(BaseModel):
    status: Optional[OrderStatus] = None
    tracking_number: Optional[str] = None
    delivery_address: Optional[str] = None
    items_description: Optional[str] = None
    total_amount: Optional[float] = None
    is_ai_active: Optional[bool] = None

class EscalationRequest(BaseModel):
    reason: str

class MessageSend(BaseModel):
    text: str

class OrderCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    client_name: str = Field(min_length=1, max_length=150)
    items_description: str = Field(min_length=1)
    total_amount: float = Field(ge=0, le=99999999.99)
    delivery_address: str = ""
