from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from app.config import settings

from sqlalchemy.engine import make_url
url=make_url(settings.DATABASE_URL)
options={}
if url.get_backend_name() in ("postgres","postgresql"):
    url=url.set(drivername="postgresql+asyncpg")
    if "sslmode" in url.query or (url.host or "").endswith(".neon.tech"):
        import ssl
        url=url.difference_update_query(["sslmode","channel_binding"])
        options["ssl"]=ssl.create_default_context()
engine=create_async_engine(url,connect_args=options,pool_pre_ping=True)
async_session_maker = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

async def get_db() -> AsyncSession:
    async with async_session_maker() as session:
        yield session