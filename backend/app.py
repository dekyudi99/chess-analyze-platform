import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
 
from config import FRONTEND_DIST, FRONTEND_LEGACY
from routers import create_api_router

app = FastAPI(title="Chess Analysis Platform")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(create_api_router())
static_dir = FRONTEND_DIST if os.path.isdir(FRONTEND_DIST) else FRONTEND_LEGACY
app.mount("/", StaticFiles(directory=static_dir, html=True), name="frontend")
