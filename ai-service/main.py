import numpy as np
from PIL import Image
import asyncio
import io
import logging
import threading
from contextlib import asynccontextmanager
from pathlib import Path

import open_clip
import torch
import os
import hmac

from dotenv import load_dotenv

from fastapi import Request
from fastapi.responses import JSONResponse

from fastapi import FastAPI, File, HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, Field
from transformers import BlipForConditionalGeneration, BlipProcessor
from ultralytics import YOLO


# ==========================================
# CONFIGURATION
# ==========================================

# Load ai-service/.env regardless of the current working directory.
# Existing process environment variables take precedence.
ENV_FILE = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_FILE, override=False)

AI_SERVICE_TOKEN = os.getenv("AI_SERVICE_TOKEN", "").strip()

DEVICE = "cpu"

CLIP_MODEL_NAME = "ViT-B-32"
CLIP_PRETRAINED = "laion2b_s34b_b79k"

CAPTION_MODEL_ID = "Salesforce/blip-image-captioning-base"
DETECTION_MODEL_ID = "yolo11n.pt"

EMBEDDING_MODEL_VERSION = "openclip-vit-b-32-laion2b"
AI_MODEL_VERSION = "blip-base-yolo11n-v1"

MAX_IMAGE_SIZE = 5 * 1024 * 1024
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}

# Avoid excessive CPU thread usage on a laptop.
torch.set_num_threads(4)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("recallvision-ai")

# Prevent multiple requests from running all models simultaneously.
inference_lock = threading.Lock()

clip_model = None
clip_preprocess = None
clip_tokenizer = None

caption_processor = None
caption_model = None

detection_model = None


# ==========================================
# MODEL INITIALIZATION
# ==========================================

def load_models():
    global clip_model
    global clip_preprocess
    global clip_tokenizer
    global caption_processor
    global caption_model
    global detection_model

    logger.info("Loading OpenCLIP model...")

    clip_model, _, clip_preprocess = open_clip.create_model_and_transforms(
        CLIP_MODEL_NAME,
        pretrained=CLIP_PRETRAINED,
    )

    clip_model = clip_model.to(DEVICE)
    clip_model.eval()

    clip_tokenizer = open_clip.get_tokenizer(CLIP_MODEL_NAME)

    logger.info("OpenCLIP loaded successfully.")

    logger.info("Loading BLIP captioning model...")

    caption_processor = BlipProcessor.from_pretrained(
        CAPTION_MODEL_ID
    )

    caption_model = BlipForConditionalGeneration.from_pretrained(
        CAPTION_MODEL_ID
    )

    caption_model = caption_model.to(DEVICE)
    caption_model.eval()

    logger.info("BLIP loaded successfully.")

    logger.info("Loading YOLO object detection model...")

    detection_model = YOLO(DETECTION_MODEL_ID)

    logger.info("YOLO loaded successfully.")
    logger.info("All RecallVision AI models are ready.")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Fail during startup instead of accepting requests and returning 503
    # repeatedly when the secret is missing.
    if not AI_SERVICE_TOKEN:
        logger.critical(
            "AI_SERVICE_TOKEN is missing. Configure it in ai-service/.env "
            "or the process environment before starting the service."
        )
        raise RuntimeError("AI_SERVICE_TOKEN is not configured.")

    logger.info("AI service authentication is configured.")
    load_models()
    yield
    logger.info("RecallVision AI service shutting down.")


app = FastAPI(
    title="RecallVision AI Service",
    version="2.0.0",
    lifespan=lifespan,
)

# ==========================================
# AI SERVICE AUTHENTICATION
# ==========================================

@app.middleware("http")
async def verify_ai_service_token(request: Request, call_next):
    # Health checks remain accessible for monitoring.
    if request.url.path in {"/", "/health"}:
        return await call_next(request)

    provided_token = request.headers.get("x-ai-service-token", "")

    if not hmac.compare_digest(provided_token, AI_SERVICE_TOKEN):
        return JSONResponse(
            status_code=401,
            content={"detail": "Unauthorized AI service request."},
        )

    return await call_next(request)

# ==========================================
# REQUEST MODELS
# ==========================================

class TextRequest(BaseModel):
    query: str = Field(min_length=1, max_length=200)


# ==========================================
# IMAGE VALIDATION
# ==========================================

def decode_image(raw: bytes) -> Image.Image:
    if not raw or len(raw) > MAX_IMAGE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Image must be between 1 byte and 5 MB",
        )

    try:
        image = Image.open(io.BytesIO(raw))
        image.verify()

        image = Image.open(io.BytesIO(raw)).convert("RGB")

        return image

    except (UnidentifiedImageError, OSError, ValueError):
        raise HTTPException(
            status_code=400,
            detail="Uploaded file is not a valid image",
        )


async def read_uploaded_image(file: UploadFile) -> Image.Image:
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=415,
            detail="Only JPG, PNG, and WEBP are supported",
        )

    try:
        raw = await file.read(MAX_IMAGE_SIZE + 1)
    finally:
        await file.close()

    return decode_image(raw)


# ==========================================
# COLOUR ESTIMATION
# ==========================================


def classify_color(image_crop: Image.Image) -> str:
    """
    Estimates the dominant visible colour in an object crop.

    Uses HSV pixel voting, central-region sampling and
    neutral-colour detection to reduce background influence.
    """

    if image_crop is None or image_crop.width < 5 or image_crop.height < 5:
        return "unknown"

    # Remove a small border to reduce background influence.
    width, height = image_crop.size

    left = int(width * 0.10)
    top = int(height * 0.10)
    right = int(width * 0.90)
    bottom = int(height * 0.90)

    if right <= left or bottom <= top:
        return "unknown"

    image = image_crop.crop(
        (left, top, right, bottom)
    ).convert("RGB").resize((128, 128))

    rgb = np.asarray(image, dtype=np.float32) / 255.0

    red = rgb[:, :, 0]
    green = rgb[:, :, 1]
    blue = rgb[:, :, 2]

    maximum = np.max(rgb, axis=2)
    minimum = np.min(rgb, axis=2)
    delta = maximum - minimum

    saturation = np.zeros_like(maximum)

    np.divide(
        delta,
        maximum,
        out=saturation,
        where=maximum > 1e-6
    )

    hue = np.zeros_like(maximum)
    valid_delta = delta > 1e-6

    red_max = (maximum == red) & valid_delta
    green_max = (maximum == green) & valid_delta
    blue_max = (maximum == blue) & valid_delta

    hue[red_max] = (
        60 * ((green[red_max] - blue[red_max]) / delta[red_max])
    ) % 360

    hue[green_max] = (
        60 * ((blue[green_max] - red[green_max]) / delta[green_max] + 2)
    )

    hue[blue_max] = (
        60 * ((red[blue_max] - green[blue_max]) / delta[blue_max] + 4)
    )

    # Ignore extremely dark pixels when detecting vivid colours.
    vivid_mask = (
        (saturation >= 0.20) &
        (maximum >= 0.15)
    )

    vivid_hues = hue[vivid_mask]

    color_counts = {}

    if len(vivid_hues) > 0:
        color_ranges = {
            "red": ((vivid_hues <= 15) | (vivid_hues >= 345)),
            "orange": ((vivid_hues > 15) & (vivid_hues <= 40)),
            "yellow": ((vivid_hues > 40) & (vivid_hues <= 70)),
            "green": ((vivid_hues > 70) & (vivid_hues <= 165)),
            "blue": ((vivid_hues > 165) & (vivid_hues <= 260)),
            "purple": ((vivid_hues > 260) & (vivid_hues <= 300)),
            "pink": ((vivid_hues > 300) & (vivid_hues < 345))
        }

        for color, mask in color_ranges.items():
            color_counts[color] = int(np.count_nonzero(mask))

        # Brown is generally a darker, less saturated orange.
        brown_mask = (
            (hue > 10) &
            (hue <= 40) &
            (maximum < 0.60) &
            (saturation >= 0.20)
        )

        color_counts["brown"] = int(np.count_nonzero(brown_mask))

    # Detect neutral colours separately.
    neutral_mask = saturation < 0.20

    neutral_values = maximum[neutral_mask]

    if len(neutral_values) > 0:
        color_counts["black"] = int(
            np.count_nonzero(neutral_values < 0.20)
        )

        color_counts["white"] = int(
            np.count_nonzero(neutral_values >= 0.75)
        )

        color_counts["gray"] = int(
            np.count_nonzero(
                (neutral_values >= 0.20) &
                (neutral_values < 0.75)
            )
        )

    if not color_counts:
        return "unknown"

    dominant_color = max(color_counts, key=color_counts.get)
    dominant_count = color_counts[dominant_color]

    total_pixels = rgb.shape[0] * rgb.shape[1]
    confidence = dominant_count / total_pixels

    # Avoid returning a colour based on a very small pixel region.
    if confidence < 0.15:
        return "unknown"

    return dominant_color


# ==========================================
# IMAGE CAPTIONING
# ==========================================

def generate_caption(image: Image.Image) -> str:
    inputs = caption_processor(
        images=image,
        return_tensors="pt",
    )

    inputs = {
        key: value.to(DEVICE)
        for key, value in inputs.items()
    }

    with torch.inference_mode():
        output = caption_model.generate(
            **inputs,
            max_new_tokens=40,
            num_beams=2,
        )

    caption = caption_processor.decode(
        output[0],
        skip_special_tokens=True,
    )

    return caption.strip()


# ==========================================
# OBJECT DETECTION
# ==========================================


def detect_objects(image: Image.Image) -> list:
    image_width, image_height = image.size

    results = detection_model.predict(
        source=image,
        device=DEVICE,
        imgsz=512,
        conf=0.35,
        iou=0.5,
        max_det=50,
        verbose=False
    )

    detected_objects = []

    for result in results:
        if result.boxes is None:
            continue

        for box in result.boxes:
            confidence = float(box.conf[0].item())

            class_id = int(box.cls[0].item())
            label = detection_model.names[class_id]

            x1, y1, x2, y2 = box.xyxy[0].tolist()

            # Keep coordinates inside the image.
            x1 = max(0, min(image_width, x1))
            y1 = max(0, min(image_height, y1))
            x2 = max(0, min(image_width, x2))
            y2 = max(0, min(image_height, y2))

            if x2 <= x1 or y2 <= y1:
                continue

            # Original object crop.
            object_crop = image.crop(
                (int(x1), int(y1), int(x2), int(y2))
            )

            dominant_color = classify_color(object_crop)

            detected_objects.append({
                "label": str(label).lower(),
                "confidence": round(confidence, 4),

                "boundingBox": {
                    "x": round(x1 / image_width, 6),
                    "y": round(y1 / image_height, 6),
                    "width": round((x2 - x1) / image_width, 6),
                    "height": round((y2 - y1) / image_height, 6)
                },

                "colors": [dominant_color]
            })

    return detected_objects


# ==========================================
# HEALTH CHECK
# ==========================================

@app.get("/")
def health():
    models_loaded = all([
        clip_model is not None,
        caption_model is not None,
        detection_model is not None,
    ])

    return {
        "service": "RecallVision AI",
        "status": "ready" if models_loaded else "loading",
        "device": DEVICE,
        "models": {
            "embedding": CLIP_MODEL_NAME,
            "captioning": CAPTION_MODEL_ID,
            "object_detection": DETECTION_MODEL_ID,
        },
    }


@app.get("/health")
def health_check():
    models_loaded = all([
        clip_model is not None,
        caption_model is not None,
        detection_model is not None,
    ])

    return {
        "service": "RecallVision AI",
        "status": "ready" if models_loaded else "loading",
        "device": DEVICE,
        "models_loaded": models_loaded,
    }


# ==========================================
# IMAGE EMBEDDING
# ==========================================

@app.post("/embed-image")
async def embed_image(file: UploadFile = File(...)):
    image = await read_uploaded_image(file)

    with inference_lock:
        tensor = clip_preprocess(image).unsqueeze(0).to(DEVICE)

        with torch.inference_mode():
            features = clip_model.encode_image(tensor)

            features = features / features.norm(
                dim=-1,
                keepdim=True,
            )

    return {
        "embedding": features[0].cpu().tolist(),
        "modelVersion": EMBEDDING_MODEL_VERSION,
    }


# ==========================================
# TEXT EMBEDDING
# ==========================================

@app.post("/embed-text")
def embed_text(body: TextRequest):
    query = body.query.strip()

    if not query:
        raise HTTPException(
            status_code=400,
            detail="Search text cannot be empty",
        )

    tokens = clip_tokenizer([query]).to(DEVICE)

    with inference_lock:
        with torch.inference_mode():
            features = clip_model.encode_text(tokens)

            features = features / features.norm(
                dim=-1,
                keepdim=True,
            )

    return {
        "embedding": features[0].cpu().tolist(),
        "modelVersion": EMBEDDING_MODEL_VERSION,
    }


# ==========================================
# COMPLETE IMAGE ANALYSIS
# ==========================================

@app.post("/analyze-image")
async def analyze_image(file: UploadFile = File(...)):
    image = await read_uploaded_image(file)

    try:
        # Run CPU-heavy inference outside the async event loop.
        def process_image():
            with inference_lock:
                caption = generate_caption(image)
                objects = detect_objects(image)

            return caption, objects

        caption, objects = await asyncio.to_thread(process_image)

        return {
            "success": True,
            "caption": caption,
            "detectedObjects": objects,
            "detectedAttributes": [],
            "embeddingModelVersion": EMBEDDING_MODEL_VERSION,
            "aiModelVersion": AI_MODEL_VERSION,
        }

    except Exception as error:
        logger.exception("Image analysis failed")

        raise HTTPException(
            status_code=500,
            detail="Image analysis failed. Check AI service logs.",
        ) from error
