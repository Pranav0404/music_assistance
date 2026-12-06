
from fastapi import FastAPI

app = FastAPI(
    title="AI Music Mentor API",
    description="Backend for acoustic guitar audio analysis",
    version="1.0.0"
)


@app.get("/")
def home():
    return {
        "message": "AI Music Mentor backend is running!",
        "status": "success"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy"
    }
