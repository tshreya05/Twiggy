"""FastAPI entry point: REST API under /api, MCP server at /mcp.

Run locally:  uvicorn app.main:app --reload
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.api import eval as eval_api
from app.data.loader import ensure_seeded
from app.mcp.server import build_mcp_app, mcp
from app.services.errors import TwiggyError

mcp_app = build_mcp_app()


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_seeded()
    async with mcp.session_manager.run():
        yield


app = FastAPI(title="Twiggy Commerce API", version="0.1.0", lifespan=lifespan)


@app.exception_handler(TwiggyError)
async def twiggy_error_handler(_: Request, exc: TwiggyError):
    return JSONResponse(status_code=exc.status, content={"error": exc.code, "message": exc.message})


@app.get("/health")
def health():
    return {"ok": True}


app.include_router(eval_api.router)

# Last: the MCP app answers /mcp; FastAPI routes above take precedence for everything else.
app.mount("/", mcp_app)
