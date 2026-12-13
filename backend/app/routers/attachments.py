import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.config import MAX_UPLOAD_BYTES, UPLOAD_DIR
from app.database import get_db
from app.models import Attachment, User
from app.schemas import AttachmentOut
from app.services import ensure_membership, serialize_attachment

router = APIRouter(prefix="/attachments", tags=["attachments"])

ALLOWED_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".gif", ".webp"}
ALLOWED_FILE_EXTS = {
    ".pdf",
    ".txt",
    ".md",
    ".csv",
    ".json",
    ".zip",
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
    ".ppt",
    ".pptx",
    ".mp3",
    ".wav",
    ".mp4",
}
ALLOWED_EXTS = ALLOWED_IMAGE_EXTS | ALLOWED_FILE_EXTS


@router.post("", response_model=AttachmentOut)
async def upload_attachment(
    conversation_id: int = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_membership(db, conversation_id, user.id)

    orig_name = Path(file.filename or "file").name
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_EXTS:
        raise HTTPException(
            status_code=400,
            detail=f"File type '{ext or 'unknown'}' is not allowed",
        )

    data = await file.read()
    if len(data) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds maximum size of {MAX_UPLOAD_BYTES // (1024 * 1024)} MB",
        )

    stored_name = f"{uuid.uuid4().hex}{ext}"
    dest = UPLOAD_DIR / stored_name
    dest.write_bytes(data)

    is_image = ext in ALLOWED_IMAGE_EXTS and (file.content_type or "").startswith("image/")
    att = Attachment(
        uploader_id=user.id,
        conversation_id=conversation_id,
        original_filename=orig_name[:255],
        stored_filename=stored_name,
        content_type=file.content_type or "application/octet-stream",
        file_size=len(data),
        is_image=is_image,
    )
    db.add(att)
    db.commit()
    db.refresh(att)
    return serialize_attachment(att)


@router.get("/{attachment_id}")
def download_attachment(
    attachment_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    att = db.query(Attachment).filter(Attachment.id == attachment_id).first()
    if not att:
        raise HTTPException(status_code=404, detail="Attachment not found")
    if att.conversation_id is not None:
        ensure_membership(db, att.conversation_id, user.id)

    safe_name = Path(att.stored_filename).name
    path = UPLOAD_DIR / safe_name
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Attachment file missing on server")

    disposition = "inline" if att.is_image else "attachment"
    return FileResponse(
        path,
        media_type=att.content_type,
        filename=att.original_filename,
        headers={
            "Content-Disposition": f'{disposition}; filename="{att.original_filename}"',
            "X-Content-Type-Options": "nosniff",
        },
    )
