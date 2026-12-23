"""FastAPI entry point: REST API under /api, MCP server at /mcp.

Run locally:  uvicorn app.main:app --reload
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import account, cart, chat, orders, restaurants, voice
from app.api import eval as eval_api
from app.config import check_jwt_secret, get_settings
from app.data.loader import ensure_seeded
from app.mcp.server import build_mcp_app, mcp
from app.services.errors import TwiggyError

mcp_app = build_mcp_app()


@asynccontextmanager
async def lifespan(_: FastAPI):
    check_jwt_secret(get_settings())
    ensure_seeded()
    async with mcp.session_manager.run():
        yield


app = FastAPI(title="Twiggy Commerce API", version="0.4.0", lifespan=lifespan)

# The web app (Next.js, another origin in development) calls the REST API with a bearer token; no cookies.
# Browser-based MCP clients (MCP Inspector at localhost:6274) call /mcp directly, so any localhost port is
# allowed too. Safe because auth is a bearer token in a header, never a cookie.
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origin_list,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "Mcp-Protocol-Version", "Mcp-Session-Id",
                   "Last-Event-ID"],
    expose_headers=["Mcp-Session-Id", "WWW-Authenticate"],
    allow_credentials=False,
)


@app.exception_handler(TwiggyError)
async def twiggy_error_handler(_: Request, exc: TwiggyError):
    return JSONResponse(status_code=exc.status, content={"error": exc.code, "message": exc.message})


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_: Request, exc: RequestValidationError):
    """Same {error, message} shape as every other API error, so the web app can show `message`."""
    first = exc.errors()[0] if exc.errors() else {}
    where = ".".join(str(x) for x in first.get("loc", ()) if x != "body")
    msg = first.get("msg", "Invalid request")
    return JSONResponse(status_code=422, content={"error": "INVALID_REQUEST",
                                                  "message": f"{where}: {msg}" if where else msg})


@app.get("/health")
def health():
    """Liveness plus a database round trip, so a deploy shows at once whether Postgres is reachable."""
    from sqlalchemy import text

    from app.db.session import engine
    try:
        with engine().connect() as conn:
            conn.execute(text("SELECT 1"))
        db = engine().dialect.name
    except Exception as e:  # report, don't crash: the page is for humans checking a deploy
        return {"ok": False, "db": f"unreachable ({type(e).__name__})"}
    return {"ok": True, "db": db}


app.include_router(eval_api.router)
app.include_router(account.router)
app.include_router(restaurants.router)
app.include_router(cart.router)
app.include_router(orders.router)
app.include_router(chat.router)
app.include_router(voice.router)

# Last: the MCP app answers /mcp; FastAPI routes above take precedence for everything else.
app.mount("/", mcp_app)
