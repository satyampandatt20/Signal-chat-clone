import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import CORS_ORIGINS
from app.database import SessionLocal, engine
from app.migrations import init_and_migrate_db
from app.routers import attachments, auth, contacts, conversations, messages, settings, users
from app.seed import seed_if_empty
from app.ws import router as ws_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)

init_and_migrate_db(engine, SessionLocal)

with SessionLocal() as db:
    seed_if_empty(db)

app = FastAPI(title="Signal Clone API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(users.router, prefix="/api")
app.include_router(settings.router, prefix="/api")
app.include_router(contacts.router, prefix="/api")
app.include_router(conversations.router, prefix="/api")
app.include_router(messages.router, prefix="/api")
app.include_router(attachments.router, prefix="/api")
app.include_router(ws_router)


@app.get("/api/health")
def health():
    return {"ok": True, "service": "signal-clone-api"}


@app.get("/")
def root():
    return {"service": "signal-clone-api", "docs": "/docs"}
