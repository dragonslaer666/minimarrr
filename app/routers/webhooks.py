from fastapi import APIRouter
from app.telegram import incoming

router = APIRouter(prefix="/webhooks", tags=["Webhooks"])
router.add_api_route("/telegram/{hook}", incoming, methods=["POST"])
