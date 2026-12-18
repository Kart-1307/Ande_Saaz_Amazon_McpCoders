import os
import sqlite3
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

import bcrypt
import jwt
from fastapi import Depends, FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field

JWT_SECRET = os.getenv("AUTH_JWT_SECRET", "change-this-local-development-secret")
JWT_ALGORITHM = "HS256"
TOKEN_TTL_HOURS = int(os.getenv("AUTH_TOKEN_TTL_HOURS", "24"))
DB_PATH = Path(os.getenv("AUTH_DB_PATH", str(Path(__file__).resolve().parents[2] / "data" / "andaaz-se.db")))
DB_PATH.parent.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="Andaaz Se Authentication API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("AUTH_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SignupRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    family_name: Optional[str] = Field(default=None, max_length=100)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ProfileUpdateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    family_name: Optional[str] = Field(default=None, max_length=100)


class AuthResponse(BaseModel):
    token: str
    user: dict


def connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    return conn


def initialize_database() -> None:
    with connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                family_name TEXT,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email)")


initialize_database()


def normalize_email(email: str) -> str:
    return email.strip().lower()


def create_token(user_id: int) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "iat": now,
        "exp": now + timedelta(hours=TOKEN_TTL_HOURS),
        "jti": secrets.token_urlsafe(16),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def public_user(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "familyName": row["family_name"],
    }


def current_user(authorization: Optional[str] = Header(default=None)) -> sqlite3.Row:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
    token = authorization.removeprefix("Bearer ").strip()
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = int(payload["sub"])
    except jwt.PyJWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Your session is invalid or has expired.")
    except (KeyError, TypeError, ValueError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authentication token.")

    with connection() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User account no longer exists.")
    return row


@app.get("/health")
def health():
    return {"ok": True, "service": "auth"}


@app.post("/auth/signup", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def signup(request: SignupRequest):
    email = normalize_email(str(request.email))
    name = request.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Name is required.")

    password_hash = bcrypt.hashpw(request.password.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode("utf-8")
    try:
        with connection() as conn:
            cursor = conn.execute(
                "INSERT INTO users (name, email, password_hash, family_name, created_at) VALUES (?, ?, ?, ?, ?)",
                (name, email, password_hash, request.family_name.strip() if request.family_name else None, datetime.now(timezone.utc).isoformat()),
            )
            user_id = cursor.lastrowid
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")

    return {"token": create_token(user_id), "user": public_user(row)}


@app.post("/auth/login", response_model=AuthResponse)
def login(request: LoginRequest):
    email = normalize_email(str(request.email))
    with connection() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email or password is incorrect.")
    try:
        valid = bcrypt.checkpw(request.password.encode("utf-8"), row["password_hash"].encode("utf-8"))
    except (ValueError, TypeError):
        valid = False
    if not valid:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email or password is incorrect.")

    return {"token": create_token(row["id"]), "user": public_user(row)}


@app.get("/auth/me")
def me(user: sqlite3.Row = Depends(current_user)):
    return {"user": public_user(user)}


@app.patch("/auth/me")
def update_me(request: ProfileUpdateRequest, user: sqlite3.Row = Depends(current_user)):
    name = request.name.strip()
    if len(name) < 2:
        raise HTTPException(status_code=422, detail="Name must be at least 2 characters.")
    family_name = request.family_name.strip() if request.family_name else None
    with connection() as conn:
        conn.execute(
            "UPDATE users SET name = ?, family_name = ? WHERE id = ?",
            (name, family_name, user["id"]),
        )
        updated = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
    return {"user": public_user(updated)}


@app.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout():
    return None
