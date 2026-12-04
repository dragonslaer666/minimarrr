"""
Отправка сообщений в мессенджеры.

В исходном проекте этого модуля не было (orders.py его импортирует),
поэтому здесь реализован рабочий вариант: если токен не настроен —
сообщение не отправляется, а логируется (демо-режим), чтобы UI не падал.
"""
import logging

import httpx

from app.config import settings
from app.models import ChannelType

logger = logging.getLogger(__name__)

TELEGRAM_API = "https://api.telegram.org"
GRAPH_API = "https://graph.facebook.com/v21.0"


def _configured(value: str | None) -> bool:
    return bool(value) and not value.startswith("your_")


async def send_message_to_channel(channel: ChannelType, recipient_id: str, text: str, cfg: dict) -> dict:
    """Отправка текста в Telegram / Instagram / WhatsApp через официальные API."""
    if channel == ChannelType.TELEGRAM:
        if not _configured(cfg.get('bot')):
            logger.warning("Telegram token не настроен — сообщение не отправлено (демо-режим)")
            return {"status": "skipped", "reason": "telegram token is not configured"}

        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.post(
                f"{TELEGRAM_API}/bot{cfg.get('bot')}/sendMessage",
                json={"chat_id": recipient_id, "text": text},
            )
            resp.raise_for_status()
            return resp.json()

    if channel in (ChannelType.INSTAGRAM, ChannelType.WHATSAPP):
        if not _configured(cfg.get('meta')):
            logger.warning("Meta token не настроен — сообщение не отправлено (демо-режим)")
            return {"status": "skipped", "reason": "meta token is not configured"}

        async with httpx.AsyncClient(timeout=15) as client:
            if channel == ChannelType.WHATSAPP:
                if not _configured(cfg.get('phone')):
                    logger.warning("WhatsApp phone number id не настроен — демо-режим")
                    return {"status": "skipped", "reason": "whatsapp phone number id is not configured"}
                resp = await client.post(
                    f"{GRAPH_API}/{cfg.get('phone')}/messages",
                    headers={"Authorization": f"Bearer {cfg.get('meta')}"},
                    json={
                        "messaging_product": "whatsapp",
                        "to": recipient_id,
                        "type": "text",
                        "text": {"body": text},
                    },
                )
            else:  # Instagram
                resp = await client.post(
                    f"{GRAPH_API}/me/messages",
                    params={"access_token": cfg.get('meta')},
                    json={
                        "recipient": {"id": recipient_id},
                        "message": {"text": text},
                    },
                )
            resp.raise_for_status()
            return resp.json()

    raise ValueError(f"Неизвестный канал: {channel}")
