import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.config import MAX_UPLOAD_BYTES, UPLOAD_DIR
from app.database import get_db
from app.models import User
from app.schemas import ProfileUpdate
from app.services import user_public

router = APIRouter(prefix="/users", tags=["users"])

ALLOWED_AVATAR_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}


@router.get("/search")
def search_users(q: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    clean = q.strip()
    if not clean:
        rows = db.query(User).filter(User.id != user.id).order_by(User.display_name.asc()).limit(25).all()
        return [user_public(u) for u in rows]
    query = f"%{clean}%"
    rows = (
        db.query(User)
        .filter(
            User.id != user.id,
            (User.username.ilike(query))
            | (User.phone.ilike(query))
            | (User.display_name.ilike(query)),
        )
        .limit(25)
        .all()
    )
    return [user_public(u) for u in rows]


@router.patch("/me")
def update_me(payload: ProfileUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if payload.display_name is not None:
        clean_name = payload.display_name.strip()
        if not clean_name:
            raise HTTPException(status_code=400, detail="Display name cannot be empty")
        user.display_name = clean_name
    if payload.about is not None:
        user.about = payload.about.strip()
    if payload.avatar_color is not None:
        user.avatar_color = payload.avatar_color
    if payload.avatar_url is not None:
        user.avatar_url = payload.avatar_url or None
    db.commit()
    db.refresh(user)
    return user_public(user)


@router.post("/me/avatar")
async def upload_avatar(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_AVATAR_EXTS or not (file.content_type or "").startswith("image/"):
        raise HTTPException(status_code=400, detail="Avatar must be a PNG, JPG, GIF, or WEBP image")

    data = await file.read()
    if len(data) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    if len(data) > min(MAX_UPLOAD_BYTES, 5 * 1024 * 1024):
        raise HTTPException(status_code=413, detail="Avatar image exceeds 5MB limit")

    filename = f"{uuid.uuid4().hex}{ext}"
    dest = UPLOAD_DIR / "avatars" / filename
    dest.write_bytes(data)

    user.avatar_url = f"/api/users/avatars/{filename}"
    db.commit()
    db.refresh(user)
    return user_public(user)


@router.get("/avatars/{filename}")
def get_avatar(filename: str):
    safe_name = Path(filename).name
    if safe_name != filename:
        raise HTTPException(status_code=400, detail="Invalid filename")
    path = UPLOAD_DIR / "avatars" / safe_name
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Avatar not found")
    return FileResponse(path, headers={"X-Content-Type-Options": "nosniff"})


@router.get("/{user_id}")
def get_user(user_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = db.query(User).filter(User.id == user_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="User not found")
    return user_public(row)
