import torch
import open_clip

MODEL_NAME = "ViT-B-32"
PRETRAINED = "laion2b_s34b_b79k"
DEVICE = torch.device("cpu")

model, _, preprocess = open_clip.create_model_and_transforms(
    MODEL_NAME,
    pretrained=PRETRAINED,
)
model = model.to(DEVICE)
model.eval()
tokenizer = open_clip.get_tokenizer(MODEL_NAME)


def generate_image_embedding(image):
    """Generate a normalized CLIP embedding from a PIL image."""
    image_tensor = preprocess(image).unsqueeze(0).to(DEVICE)
    with torch.inference_mode():
        embedding = model.encode_image(image_tensor)
        embedding = embedding / embedding.norm(dim=-1, keepdim=True)
    return embedding.squeeze(0).cpu().tolist()


def generate_text_embedding(text: str):
    """Generate a normalized CLIP embedding from text."""
    tokens = tokenizer([text]).to(DEVICE)
    with torch.inference_mode():
        embedding = model.encode_text(tokens)
        embedding = embedding / embedding.norm(dim=-1, keepdim=True)
    return embedding.squeeze(0).cpu().tolist()
