
from io import BytesIO

from fastapi import FastAPI, HTTPException, UploadFile, File
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, Field

from app.clip_model import (
    generate_image_embedding,
    generate_text_embedding,
)

MAX_IMAGE_SIZE = 10 * 1024 * 1024

app = FastAPI(
    title="RecallVision AI Service",
    description="AI-powered image understanding and semantic search",
    version="1.1.0",
)


class TextRequest(BaseModel):
    # "text" is the canonical field.
    # "query" maintains compatibility with the existing Express backend.
    text: str | None = Field(default=None, min_length=1, max_length=500)
    query: str | None = Field(default=None, min_length=1, max_length=500)


@app.get("/")
def root():
    return {
        "success": True,
        "service": "RecallVision AI",
        "message": "AI service is running",
    }


@app.get("/health")
def health():
    return {
        "success": True,
        "model": "ViT-B-32",
        "device": "cpu",
        "status": "ready",
    }


async def process_image_upload(file: UploadFile):
    allowed_types = {
        "image/jpeg",
        "image/png",
        "image/webp",
    }

    try:
        if file.content_type not in allowed_types:
            raise HTTPException(
                status_code=400,
                detail="Only JPEG, PNG and WebP images are supported.",
            )

        # Read one byte beyond the limit to detect oversized uploads.
        contents = await file.read(MAX_IMAGE_SIZE + 1)

        if not contents:
            raise HTTPException(
                status_code=400,
                detail="Uploaded image is empty.",
            )

        if len(contents) > MAX_IMAGE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Image must be smaller than 10 MB.",
            )

        try:
            image = Image.open(BytesIO(contents))
            image.verify()

            # Reopen after verify because verify() invalidates the image object.
            image = Image.open(BytesIO(contents)).convert("RGB")

        except (UnidentifiedImageError, OSError, ValueError):
            raise HTTPException(
                status_code=400,
                detail="Invalid or unsupported image file.",
            )

        embedding = generate_image_embedding(image)

        return {
            "success": True,
            "dimensions": len(embedding),
            "embedding": embedding,
        }

    finally:
        await file.close()


# Canonical endpoint
@app.post("/embeddings/image")
# Backward-compatible endpoint used by photoRoutes.js
@app.post("/embed-image", include_in_schema=False)
async def image_embedding(file: UploadFile = File(...)):
    return await process_image_upload(file)


def process_text_embedding(request: TextRequest):
    prompt = request.text or request.query

    if not prompt:
        raise HTTPException(
            status_code=422,
            detail="Provide either 'text' or 'query'.",
        )

    try:
        embedding = generate_text_embedding(prompt.strip())

        return {
            "success": True,
            "dimensions": len(embedding),
            "embedding": embedding,
        }

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail="Could not generate text embedding.",
        ) from error


# Canonical endpoint
@app.post("/embeddings/text")
# Backward-compatible endpoint used by photoRoutes.js
@app.post("/embed-text", include_in_schema=False)
def text_embedding(request: TextRequest):
    return process_text_embedding(request)
