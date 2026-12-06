
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="AI Music Mentor API",
    description="Backend for acoustic guitar audio analysis",
    version="1.0.0"
)

# Allow our frontend to communicate with the backend.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Upload storage configuration
UPLOAD_DIR = Path(__file__).resolve().parent / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_FILE_SIZE = 50 * 1024 * 1024  # 50 MB

ALLOWED_EXTENSIONS = {".wav", ".mp3"}

ALLOWED_CONTENT_TYPES = {
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
    "audio/vnd.wave",
    "audio/mpeg",
    "audio/mp3",
    "application/octet-stream",
}


@app.get("/")
def home():
    return {
        "message": "AI Music Mentor backend is running!",
        "status": "success"
    }


@app.get("/health")
def health_check():
    return {"status": "healthy"}


@app.post("/upload-audio")
async def upload_audio(file: UploadFile = File(...)):

    # 1. Validate the file extension.
    original_name = Path(file.filename or "").name
    extension = Path(original_name).suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Only WAV and MP3 files are supported."
        )

    # 2. Validate the content type.
    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Unsupported audio content type."
        )

    # 3. Generate a unique filename.
    unique_filename = f"{uuid4().hex}{extension}"
    file_path = UPLOAD_DIR / unique_filename

    file_size = 0

    try:
        # 4. Save the file in chunks.
        with file_path.open("wb") as destination:

            while True:
                chunk = await file.read(1024 * 1024)

                if not chunk:
                    break

                file_size += len(chunk)

                # 5. Enforce the maximum file size.
                if file_size > MAX_FILE_SIZE:
                    raise HTTPException(
                        status_code=413,
                        detail="File exceeds the 50 MB limit."
                    )

                destination.write(chunk)

    except Exception:
        # Remove incomplete files if an upload fails.
        if file_path.exists():
            file_path.unlink()
        raise

    finally:
        await file.close()

    # 6. Return upload confirmation.
    return {
        "message": "Audio uploaded successfully!",
        "status": "success",
        "original_filename": original_name,
        "stored_filename": unique_filename,
        "file_size_bytes": file_size,
        "format": extension.replace(".", "").upper()
    }
