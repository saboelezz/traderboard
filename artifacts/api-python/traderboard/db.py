"""The PostgreSQL database both servers share. Its tables are described in lib/db/src/schema."""
import json

import asyncpg

from . import settings


async def _prepare(connection: asyncpg.Connection) -> None:
    # Short decimals ("real" columns) as they were written, 0.1 and not 0.10000000149.
    await connection.set_type_codec("float4", schema="pg_catalog", encoder=str, decoder=float, format="text")
    await connection.set_type_codec("jsonb", schema="pg_catalog", encoder=json.dumps, decoder=json.loads)


async def open_pool() -> asyncpg.Pool:
    return await asyncpg.create_pool(settings.DATABASE_URL, min_size=1, max_size=8, init=_prepare, command_timeout=30)
