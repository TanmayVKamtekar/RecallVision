const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const axios = require("axios");
const FormData = require("form-data");
const crypto = require("crypto");

const Photo = require("../models/Photo");
const cloudinary = require("../config/cloudinary");
const protect = require("../middleware/auth");
const { normalizeTags, escapeRegex } = require("../utils/validators");

const router = express.Router();
// ==========================================
// AI SERVICE AUTHENTICATION
// ==========================================

function getAIServiceHeaders() {
  const token = process.env.AI_SERVICE_TOKEN;

  if (!token) {
    throw new Error("AI_SERVICE_TOKEN is not configured");
  }

  return {
    "x-ai-service-token": token,
  };
}

function getAIServiceBaseUrl() {
  const configuredUrl = process.env.AI_SERVICE_URL;

  if (!configuredUrl) {
    throw new Error("AI_SERVICE_URL is not configured");
  }

  // Remove trailing slashes to prevent URLs such as //embed-text.
  const baseUrl = configuredUrl.trim().replace(/\/+$/, "");

  if (!/^https?:\/\//i.test(baseUrl)) {
    throw new Error("AI_SERVICE_URL must be a valid HTTP or HTTPS URL");
  }

  return baseUrl;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_BULK_FILES = 100;

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_BULK_FILES,
  },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_TYPES.includes(file.mimetype)) {
      return cb(
        new Error("Only JPG, PNG, and WEBP images are allowed")
      );
    }

    cb(null, true);
  },
});

// ==========================================
// CLOUDINARY UPLOAD HELPER
// ==========================================

function uploadToCloudinary(buffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "recallvision",
        resource_type: "image",
        allowed_formats: ["jpg", "jpeg", "png", "webp"],
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );

    stream.end(buffer);
  });
}

// ==========================================
// AI EMBEDDING HELPER
// ==========================================

async function createEmbedding(buffer, mimetype) {
  const form = new FormData();

  form.append("file", buffer, {
    filename: `upload.${mimetype.split("/")[1] || "jpg"}`,
    contentType: mimetype,
  });

  const response = await axios.post(
    `${getAIServiceBaseUrl()}/embed-image`,
    form,
    {
  headers: {
    ...form.getHeaders(),
    ...getAIServiceHeaders(),
  },
  timeout: 180000,
  maxBodyLength: 6 * 1024 * 1024,
}
  );

  const embedding = response.data?.embedding;
  const modelVersion = response.data?.modelVersion;

  if (
    !Array.isArray(embedding) ||
    embedding.length !== 512 ||
    !embedding.every(Number.isFinite)
  ) {
    throw new Error("Invalid image embedding returned by AI service");
  }

  if (!modelVersion || typeof modelVersion !== "string") {
    throw new Error("AI service did not return an embedding model version");
  }

  return {
    embedding,
    modelVersion,
  };
}

// ==========================================
// AI IMAGE ANALYSIS HELPER
// ==========================================

async function createImageAnalysis(buffer, mimetype) {
  const form = new FormData();

  form.append("file", buffer, {
    filename: `upload.${mimetype.split("/")[1] || "jpg"}`,
    contentType: mimetype,
  });

  const response = await axios.post(
  `${getAIServiceBaseUrl()}/analyze-image`,
  form,
  {
    headers: {
      ...form.getHeaders(),
      ...getAIServiceHeaders(),
    },
    timeout: 240000,
    maxBodyLength: 6 * 1024 * 1024,
  }
);

  const data = response.data;

  if (
    !data ||
    data.success !== true ||
    typeof data.caption !== "string" ||
    !Array.isArray(data.detectedObjects)
  ) {
    throw new Error("Invalid image analysis returned by AI service");
  }

  return {
    aiCaption: data.caption.slice(0, 1000),
    detectedObjects: data.detectedObjects,
    detectedAttributes: Array.isArray(data.detectedAttributes)
      ? data.detectedAttributes
      : [],
    embeddingModelVersion: data.embeddingModelVersion || "",
    aiModelVersion: data.aiModelVersion || "",
  };
}


const SMART_TAG_RULES = {
  People: [
    "person", "people", "man", "woman", "boy", "girl",
    "child", "baby", "face"
  ],
  Animals: [
    "bird", "cat", "dog", "horse", "sheep", "cow",
    "elephant", "bear", "zebra", "giraffe", "animal"
  ],
  Food: [
    "food", "pizza", "burger", "sandwich", "cake",
    "fruit", "vegetable", "bottle", "cup", "dining"
  ],
  Nature: [
    "tree", "plant", "flower", "grass", "mountain",
    "forest", "beach", "sky", "water", "lake", "ocean"
  ],
  Vehicles: [
    "car", "bus", "truck", "motorcycle", "bicycle",
    "train", "airplane", "boat", "vehicle"
  ],
  Architecture: [
    "building", "house", "bridge", "tower", "church",
    "architecture", "room", "door"
  ],
  Electronics: [
    "laptop", "computer", "keyboard", "mouse",
    "mobile phone", "cell phone", "camera", "tv",
    "television", "monitor"
  ],
};

const STOP_WORDS = new Set([
  "the", "and", "with", "from", "this", "that", "there",
  "are", "was", "were", "has", "have", "into", "over",
  "under", "near", "some", "many", "one", "two", "image",
  "photo", "picture", "showing", "shows", "appears"
]);

function normalizeSmartTag(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, " ")
    .slice(0, 40);
}

function generateSmartTags(analysis, title = "") {
  if (!analysis) return [];

  const tags = new Set();

  // YOLO detected objects.
  for (const object of analysis.detectedObjects || []) {
    const label = normalizeSmartTag(object.label);

    if (label && (object.confidence ?? 1) >= 0.35) {
      tags.add(label);
    }

    // Include detected object colours.
    for (const color of object.colors || []) {
      const normalizedColor = normalizeSmartTag(color);
      if (normalizedColor) tags.add(normalizedColor);
    }
  }

  // Existing AI-detected attributes.
  for (const attribute of analysis.detectedAttributes || []) {
    const normalized = normalizeSmartTag(attribute);
    if (normalized) tags.add(normalized);
  }

  // Extract useful keywords from the BLIP caption.
  const captionWords = normalizeSmartTag(analysis.aiCaption)
    .split(" ")
    .filter(
      word =>
        word.length >= 3 &&
        !STOP_WORDS.has(word) &&
        !/^\d+$/.test(word)
    );

  for (const word of captionWords) {
    tags.add(word);
  }

  // Generate category tags for Smart Albums.
  const searchableText = [
    analysis.aiCaption || "",
    ...(analysis.detectedObjects || []).map(obj => obj.label),
    ...(analysis.detectedAttributes || []),
  ]
    .join(" ")
    .toLowerCase();

  for (const [category, keywords] of Object.entries(SMART_TAG_RULES)) {
    const matches = keywords.some(keyword => {
      const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`\\b${escaped}\\b`, "i").test(searchableText);
    });

    if (matches) {
      tags.add(category.toLowerCase());
    }
  }

  // Simple screenshot detection from the uploaded filename/title.
  if (/\bscreenshot\b|\bscreen shot\b|\bscreen capture\b/i.test(title)) {
    tags.add("screenshots");
  }

  return [...tags].slice(0, 40);
}


// ==========================================
// SHARED PHOTO PROCESSING FUNCTION
// ==========================================

async function processPhoto(file, userId, metadata = {}) {
  let cloudinaryResult = null;

  try {
    const title = String(metadata.title || "").trim();
    const album = String(
      metadata.album || "Uncategorized"
    ).trim();

    if (!title || title.length > 150 || album.length > 100) {
      throw new Error("Enter a valid title and album name");
    }

    const tags = normalizeTags(metadata.tags || "[]");

    // Generate an exact file hash from original image bytes.
    // Identical files will have identical SHA-256 hashes.
    const fileHash = crypto
      .createHash("sha256")
      .update(file.buffer)
      .digest("hex");

    // 1. Upload original image to Cloudinary.
    cloudinaryResult = await uploadToCloudinary(file.buffer);

    if (!cloudinaryResult?.secure_url || !cloudinaryResult?.public_id) {
      throw new Error("Cloudinary upload failed");
    }

    let embedding = null;
let embeddingModelVersion = "";
    let analysis = null;
    let aiProcessingStatus = "not_started";
    const aiErrors = [];

    // 2. Generate embedding and image analysis independently.
    if (process.env.AI_SERVICE_URL) {
      aiProcessingStatus = "processing";

      const [embeddingResult, analysisResult] =
        await Promise.allSettled([
          createEmbedding(file.buffer, file.mimetype),
          createImageAnalysis(file.buffer, file.mimetype),
        ]);

      if (embeddingResult.status === "fulfilled") {
  embedding = embeddingResult.value.embedding;
  embeddingModelVersion = embeddingResult.value.modelVersion;
} else {
        const message =
          embeddingResult.reason?.message || "Embedding failed";

        aiErrors.push(`Embedding: ${message}`);
        console.error("AI embedding failed:", message);
      }

      if (analysisResult.status === "fulfilled") {
        analysis = analysisResult.value;
      } else {
        const message =
          analysisResult.reason?.message || "Image analysis failed";

        aiErrors.push(`Analysis: ${message}`);
        console.error("AI image analysis failed:", message);
      }

      aiProcessingStatus =
        embedding && analysis ? "completed" : "failed";
    }

    // 3. Create MongoDB document.
    const photoData = {
      user: userId,
      title,
      album: album || "Uncategorized",
      tags,
      imageUrl: cloudinaryResult.secure_url,
      publicId: cloudinaryResult.public_id,
      fileHash,
      aiProcessingStatus,
      aiProcessingError: aiErrors.join("; ").slice(0, 500),
    };

    if (embedding) {
  photoData.embedding = embedding;
  photoData.embeddingModelVersion = embeddingModelVersion;
}

    if (analysis) {
      photoData.aiCaption = analysis.aiCaption;
      photoData.detectedObjects = analysis.detectedObjects;
      photoData.detectedAttributes = analysis.detectedAttributes;

      photoData.smartTags = generateSmartTags(
        analysis,
        title
      );

      photoData.embeddingModelVersion =
        analysis.embeddingModelVersion;

      photoData.aiModelVersion =
        analysis.aiModelVersion;

      photoData.aiProcessedAt = new Date();
    }

    const photo = await Photo.create(photoData);

    console.log(
      `[RecallVision] Photo ${photo._id} saved. ` +
      `Embedding: ${Boolean(embedding)}, ` +
      `Analysis: ${Boolean(analysis)}, ` +
      `Status: ${aiProcessingStatus}`
    );

    return {
      success: true,
      photo,
    };
  } catch (error) {
    console.error("Photo processing failed:", error.message);

    // Remove orphaned Cloudinary image if MongoDB creation fails.
    if (cloudinaryResult?.public_id) {
      try {
        await cloudinary.uploader.destroy(
          cloudinaryResult.public_id,
          { resource_type: "image" }
        );
      } catch (cleanupError) {
        console.error(
          "Cloudinary cleanup failed:",
          cleanupError.message
        );
      }
    }

    return {
      success: false,
      error: error.message || "Photo upload failed",
    };
  }
}

// ==========================================
// AUTHENTICATION
// ==========================================

router.use(protect);



// ==========================================
// FIND SIMILAR PHOTOS
// GET /api/photos/:id/similar
// Uses existing OpenCLIP embeddings only.
// ==========================================

router.get("/:id/similar", async (req, res, next) => {
  try {
    const { id } = req.params;

    // Validate MongoDB ObjectId.
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid photo ID.",
      });
    }

    // Find selected photo belonging to authenticated user.
    const selectedPhoto = await Photo.findOne({
      _id: id,
      user: req.user.id,
      deletedAt: null,
    })
      .select("_id embedding embeddingModelVersion")
      .lean();

    if (!selectedPhoto) {
      return res.status(404).json({
        success: false,
        message: "Photo not found.",
      });
    }

    const targetVector = selectedPhoto.embedding;

    // Check whether the selected photo has a valid embedding.
    if (
      !Array.isArray(targetVector) ||
      targetVector.length !== 512 ||
      !targetVector.every(Number.isFinite)
    ) {
      return res.status(200).json({
        success: true,
        message: "This photo does not have a valid AI embedding yet.",
        count: 0,
        photos: [],
      });
    }

    // Fetch other active photos belonging to this user.
    const candidates = await Photo.find({
      user: req.user.id,
      deletedAt: null,
      _id: { $ne: selectedPhoto._id },
      embedding: { $exists: true, $ne: [] },
    })
      .select(
        "_id title imageUrl album tags createdAt embedding embeddingModelVersion"
      )
      .lean();

    const targetModel = selectedPhoto.embeddingModelVersion;

    const targetMagnitude = Math.sqrt(
      targetVector.reduce(
        (sum, value) => sum + value * value,
        0
      )
    );

    if (
      !Number.isFinite(targetMagnitude) ||
      targetMagnitude === 0
    ) {
      return res.status(200).json({
        success: true,
        message: "The selected photo has an invalid embedding.",
        count: 0,
        photos: [],
      });
    }

    // Calculate cosine similarity.
    const rankedPhotos = candidates
      .map((candidate) => {
        const vector = candidate.embedding;

        if (
          !Array.isArray(vector) ||
          vector.length !== targetVector.length ||
          !vector.every(Number.isFinite)
        ) {
          return null;
        }

        // Do not compare embeddings from different model versions.
        if (
          targetModel &&
          candidate.embeddingModelVersion &&
          candidate.embeddingModelVersion !== targetModel
        ) {
          return null;
        }

        const dotProduct = vector.reduce(
          (sum, value, index) =>
            sum + value * targetVector[index],
          0
        );

        const magnitude = Math.sqrt(
          vector.reduce(
            (sum, value) => sum + value * value,
            0
          )
        );

        if (
          !Number.isFinite(magnitude) ||
          magnitude === 0
        ) {
          return null;
        }

        const similarity =
          dotProduct / (targetMagnitude * magnitude);

        // Minimum similarity threshold: 20%.
        if (
          !Number.isFinite(similarity) ||
          similarity < 0.20
        ) {
          return null;
        }

        // Never expose embedding vectors to the frontend.
        const {
          embedding,
          embeddingModelVersion,
          ...safePhoto
        } = candidate;

        return {
          ...safePhoto,
          similarity: Number(
            (
              Math.max(0, Math.min(1, similarity)) * 100
            ).toFixed(1)
          ),
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, 12);

    return res.status(200).json({
      success: true,
      count: rankedPhotos.length,
      photos: rankedPhotos,
    });
  } catch (error) {
    console.error("Similar photos error:", error.message);
    next(error);
  }
});




// ==========================================
// BACKFILL SHA-256 HASHES FOR OLD PHOTOS
// POST /api/photos/duplicates/backfill
// ==========================================

router.post("/duplicates/backfill", async (req, res, next) => {
  try {
    const requestedLimit = Number.parseInt(req.body?.limit, 10) || 25;
    const limit = Math.min(50, Math.max(1, requestedLimit));

    const photos = await Photo.find({
      user: req.user.id,
      deletedAt: null,
      $or: [
        { fileHash: { $exists: false } },
        { fileHash: null },
        { fileHash: "" },
      ],
    })
      .select("_id imageUrl")
      .limit(limit)
      .lean();

    const results = {
      processed: 0,
      failed: 0,
      skipped: 0,
      errors: [],
    };

    for (const photo of photos) {
      try {
        // Only allow images hosted on Cloudinary.
        const imageUrl = new URL(photo.imageUrl);

        if (
          imageUrl.protocol !== "https:" ||
          imageUrl.hostname !== "res.cloudinary.com"
        ) {
          throw new Error("Image URL is not an approved Cloudinary URL");
        }

        const response = await axios.get(photo.imageUrl, {
          responseType: "arraybuffer",
          timeout: 30000,
          maxContentLength: MAX_FILE_SIZE,
          maxBodyLength: MAX_FILE_SIZE,
          maxRedirects: 0,
        });

        const contentType = String(
          response.headers["content-type"] || ""
        ).toLowerCase();

        if (!contentType.startsWith("image/")) {
          throw new Error("Cloudinary response is not an image");
        }

        const buffer = Buffer.from(response.data);

        if (!buffer.length || buffer.length > MAX_FILE_SIZE) {
          throw new Error("Invalid image size");
        }

        const fileHash = crypto
          .createHash("sha256")
          .update(buffer)
          .digest("hex");

        const updateResult = await Photo.updateOne(
          {
            _id: photo._id,
            user: req.user.id,
            deletedAt: null,
            $or: [
              { fileHash: { $exists: false } },
              { fileHash: null },
              { fileHash: "" },
            ],
          },
          {
            $set: { fileHash },
          },
          { runValidators: true }
        );

        if (updateResult.modifiedCount === 1) {
          results.processed++;
        } else {
          results.skipped++;
        }
      } catch (error) {
        results.failed++;

        results.errors.push({
          photoId: String(photo._id),
          reason: error.message,
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: "Duplicate hash backfill batch completed",
      totalFound: photos.length,
      ...results,
      remaining: await Photo.countDocuments({
        user: req.user.id,
        deletedAt: null,
        $or: [
          { fileHash: { $exists: false } },
          { fileHash: null },
          { fileHash: "" },
        ],
      }),
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// SINGLE PHOTO UPLOAD
// ==========================================

router.post(
  "/upload",
  upload.single("photo"),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          message: "Select an image to upload",
        });
      }

      const result = await processPhoto(
        req.file,
        req.user.id,
        req.body
      );

      if (!result.success) {
        return res.status(400).json({
                    message: result.error,
        });
      }

      return res.status(201).json({
        message: "Photo uploaded successfully",
        photo: result.photo,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// BULK PHOTO UPLOAD
// ==========================================

router.post(
  "/bulk-upload",
  upload.array("photos", MAX_BULK_FILES),
  async (req, res, next) => {
    try {
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({
          message: "Select at least one image",
        });
      }

      const album = String(
        req.body.album || "Uncategorized"
      ).trim();

      if (album.length > 100) {
        return res.status(400).json({
          message: "Album name cannot exceed 100 characters",
        });
      }

      let tags;

      try {
        tags = normalizeTags(req.body.tags || "[]");
      } catch {
        return res.status(400).json({
          message: "Invalid tags format",
        });
      }

      const results = [];

      // Process sequentially to avoid overwhelming
      // Cloudinary and server memory.
      for (const file of req.files) {
        const title = String(
          file.originalname || "Untitled"
        )
          .replace(/\.[^.]+$/, "")
          .trim()
          .slice(0, 150);

        const result = await processPhoto(
          file,
          req.user.id,
          {
            title: title || "Untitled",
            album,
            tags: JSON.stringify(tags),
          }
        );

        results.push({
          filename: file.originalname,
          ...result,
        });
      }

      const successful = results.filter(
        (result) => result.success
      );

      const failed = results.filter(
        (result) => !result.success
      );

      return res.status(
        successful.length > 0 ? 200 : 400
      ).json({
        message: "Bulk upload processing completed",
        total: results.length,
        successful: successful.length,
        failed: failed.length,
        results,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// LIST AND SEARCH ACTIVE PHOTOS
// ==========================================

router.get("/", async (req, res, next) => {
  try {
    const search = String(
      req.query.search || ""
    ).trim().slice(0, 100);

    const album = String(
      req.query.album || ""
    ).trim().slice(0, 100);

    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      60,
      Math.max(
        1,
        Number.parseInt(req.query.limit, 10) || 24
      )
    );

    const filter = {
      user: req.user.id,
      deletedAt: null,
    };

    if (album) {
      filter.album = album;
    }

    if (search) {
      const regex = new RegExp(
        escapeRegex(search),
        "i"
      );

      filter.$or = [
        { title: regex },
        { album: regex },
        { tags: regex },
      ];
    }

    const [photos, total] = await Promise.all([
      Photo.find(filter)
        .select("-embedding")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Photo.countDocuments(filter),
    ]);

    return res.json({
      photos,
      total,
      page,
      pages: Math.ceil(total / limit),
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// GET ACTIVE ALBUMS
// ==========================================

router.get("/albums", async (req, res, next) => {
  try {
    const albums = await Photo.distinct(
      "album",
      {
        user: req.user.id,
        deletedAt: null,
      }
    );

    return res.json({
      albums: albums.sort((a, b) =>
        a.localeCompare(b)
      ),
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// SMART ALBUMS
// GET /api/photos/smart-albums
// ==========================================

router.get("/smart-albums", async (req, res, next) => {
  try {
    const categories = Object.keys(SMART_TAG_RULES).map((name) => ({
      name,
      slug: name.toLowerCase(),
    }));

    const counts = await Photo.aggregate([
      {
        $match: {
          user: new mongoose.Types.ObjectId(req.user.id),
          deletedAt: null,
          smartTags: { $exists: true, $ne: [] },
        },
      },
      { $unwind: "$smartTags" },
      {
        $group: {
          _id: "$smartTags",
          count: { $sum: 1 },
        },
      },
    ]);

    const countMap = new Map(
      counts.map((item) => [item._id, item.count])
    );

    const smartAlbums = categories.map((category) => ({
      ...category,
      count: countMap.get(category.slug) || 0,
    }));

    return res.status(200).json({
      success: true,
      smartAlbums,
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// GET PHOTOS IN A SMART ALBUM
// GET /api/photos/smart-albums/:slug
// ==========================================

router.get("/smart-albums/:slug", async (req, res, next) => {
  try {
    const slug = String(req.params.slug || "")
      .toLowerCase()
      .trim();

    const validSlugs = Object.keys(SMART_TAG_RULES).map((name) =>
      name.toLowerCase()
    );

    if (!validSlugs.includes(slug)) {
      return res.status(400).json({
        success: false,
        message: "Invalid smart album category.",
      });
    }

    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      60,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 24)
    );

    const filter = {
      user: req.user.id,
      deletedAt: null,
      smartTags: slug,
    };

    const [photos, total] = await Promise.all([
      Photo.find(filter)
        .select("-embedding")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Photo.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      category: slug,
      photos,
      total,
      page,
      pages: Math.ceil(total / limit),
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// BACKFILL SMART TAGS FOR EXISTING PHOTOS
// POST /api/photos/smart-tags/backfill
// ==========================================

router.post("/smart-tags/backfill", async (req, res, next) => {
  try {
    const requestedLimit = Number.parseInt(req.body?.limit, 10) || 25;
    const limit = Math.min(50, Math.max(1, requestedLimit));

    // Find active photos that have no smart tags but already have AI metadata.
    // $and is important: JavaScript object literals cannot contain two effective
    // $or keys at the same level; the latter would overwrite the former.
    const filter = {
      user: req.user.id,
      deletedAt: null,
      $and: [
        {
          $or: [
            { smartTags: { $exists: false } },
            { smartTags: null },
            { smartTags: { $size: 0 } },
          ],
        },
        {
          $or: [
            { aiCaption: { $exists: true, $ne: "" } },
            { detectedObjects: { $exists: true, $ne: [] } },
            { detectedAttributes: { $exists: true, $ne: [] } },
          ],
        },
      ],
    };

    const photos = await Photo.find(filter)
  .select("_id title aiCaption detectedObjects detectedAttributes")
  .sort({ createdAt: 1 })
  .limit(limit)
  .lean();

    const results = {
      processed: 0,
      skipped: 0,
      failed: 0,
      errors: [],
    };

    for (const photo of photos) {
      try {
        const analysis = {
          aiCaption: photo.aiCaption || "",
          detectedObjects: photo.detectedObjects || [],
          detectedAttributes: photo.detectedAttributes || [],
        };

        const smartTags = generateSmartTags(analysis, photo.title || "");

        if (!Array.isArray(smartTags) || smartTags.length === 0) {
          results.skipped++;
          continue;
        }

        // Avoid overwriting tags if another request has already populated them.
        const updateResult = await Photo.updateOne(
          {
            _id: photo._id,
            user: req.user.id,
            deletedAt: null,
            $or: [
              { smartTags: { $exists: false } },
              { smartTags: null },
              { smartTags: { $size: 0 } },
            ],
          },
          { $set: { smartTags } },
          { runValidators: true }
        );

        if (updateResult.modifiedCount === 1) {
          results.processed++;
        } else {
          results.skipped++;
        }
      } catch (error) {
        results.failed++;
        results.errors.push({
          photoId: String(photo._id),
          reason: error.message,
        });
      }
    }

    const remaining = await Photo.countDocuments(filter);

    return res.status(200).json({
      success: true,
      message: "Smart tag backfill batch completed.",
      totalFound: photos.length,
      ...results,
      remaining,
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// GET FAVORITE PHOTOS
// ==========================================

router.get("/favorites", async (req, res, next) => {
  try {
    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      60,
      Math.max(
        1,
        Number.parseInt(req.query.limit, 10) || 24
      )
    );

    const filter = {
      user: req.user.id,
      isFavorite: true,
      deletedAt: null,
    };

    const [photos, total] = await Promise.all([
      Photo.find(filter)
        .select("-embedding")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Photo.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      photos,
      total,
      page,
      pages: Math.ceil(total / limit),
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// TRASH: GET TRASHED PHOTOS
// ==========================================

router.get("/trash", async (req, res, next) => {
  try {
    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      60,
      Math.max(
        1,
        Number.parseInt(req.query.limit, 10) || 24
      )
    );

    const filter = {
      user: req.user.id,
      deletedAt: { $ne: null },
    };

    const [photos, total] = await Promise.all([
      Photo.find(filter)
        .select("-embedding")
        .sort({ deletedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Photo.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      photos,
      total,
      page,
      pages: Math.ceil(total / limit),
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// TOGGLE PHOTO FAVORITE STATUS
// ==========================================

router.patch("/:id/favorite", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid photo ID.",
      });
    }

    if (typeof req.body.isFavorite !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isFavorite must be true or false.",
      });
    }

    const photo = await Photo.findOneAndUpdate(
      {
        _id: id,
        user: req.user.id,
        deletedAt: null,
      },
      {
        $set: {
          isFavorite: req.body.isFavorite,
        },
      },
      {
        new: true,
        runValidators: true,
      }
    ).select("-embedding");

    if (!photo) {
      return res.status(404).json({
        success: false,
        message: "Photo not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: photo.isFavorite
        ? "Photo added to favorites."
        : "Photo removed from favorites.",
      photo,
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// RESTORE PHOTO OR MOVE PHOTO TO TRASH
// ==========================================

router.patch("/:id/trash", async (req, res, next) => {
  try {
    const { id } = req.params;
    const { action } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid photo ID.",
      });
    }

    if (!["restore", "trash"].includes(action)) {
      return res.status(400).json({
        success: false,
        message: 'Action must be either "restore" or "trash".',
      });
    }

    const filter = {
      _id: id,
      user: req.user.id,
      ...(action === "restore"
        ? { deletedAt: { $ne: null } }
        : { deletedAt: null }),
    };

    const photo = await Photo.findOneAndUpdate(
      filter,
      {
        $set: {
          deletedAt: action === "restore"
            ? null
            : new Date(),
        },
      },
      {
        new: true,
        runValidators: true,
      }
    ).select("-embedding");

    if (!photo) {
      return res.status(404).json({
        success: false,
        message: action === "restore"
          ? "Photo not found in Trash."
          : "Photo not found or already in Trash.",
      });
    }

    return res.status(200).json({
      success: true,
      message: action === "restore"
        ? "Photo restored."
        : "Photo moved to Trash.",
      photo,
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// PERMANENTLY DELETE A TRASHED PHOTO
// ==========================================

router.delete("/:id/permanent", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid photo ID.",
      });
    }

    const photo = await Photo.findOne({
      _id: id,
      user: req.user.id,
      deletedAt: { $ne: null },
    }).select("_id publicId");

    if (!photo) {
      return res.status(404).json({
        success: false,
        message: "Photo not found in Trash.",
      });
    }

    // Delete the Cloudinary asset first.
    // Keep the database record if Cloudinary fails.
    if (photo.publicId) {
      const cloudinaryResult = await cloudinary.uploader.destroy(
        photo.publicId,
        {
          resource_type: "image",
          invalidate: true,
        }
      );

      if (
        !["ok", "not found"].includes(
          cloudinaryResult?.result
        )
      ) {
        return res.status(502).json({
          success: false,
          message: "Cloudinary could not delete this image. The photo remains in Trash; please retry.",
        });
      }
    }

    await Photo.deleteOne({
      _id: photo._id,
      user: req.user.id,
      deletedAt: { $ne: null },
    });

    return res.status(200).json({
      success: true,
      message: "Photo permanently deleted.",
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// EMPTY TRASH
// ==========================================
router.delete("/trash/empty", async (req, res, next) => {
  try {
    const trashedPhotos = await Photo.find({
      user: req.user.id,
      deletedAt: { $ne: null },
    }).select("_id publicId");

    if (trashedPhotos.length === 0) {
      return res.status(200).json({
        success: true,
        message: "Trash is already empty.",
        deletedCount: 0,
        cloudinaryCleanupFailed: 0,
      });
    }

    const photosWithPublicIds = trashedPhotos.filter(
      (photo) => photo.publicId
    );

    const cleanupResults = await Promise.allSettled(
      photosWithPublicIds.map((photo) =>
        cloudinary.uploader.destroy(
          photo.publicId,
          {
            resource_type: "image",
            invalidate: true,
          }
        )
      )
    );

    const failedIds = new Set();
    let cleanupIndex = 0;

    for (const photo of trashedPhotos) {
      if (!photo.publicId) {
        continue;
      }

      const result = cleanupResults[cleanupIndex++];

      if (
        result.status === "rejected" ||
        !["ok", "not found"].includes(
          result.value?.result
        )
      ) {
        failedIds.add(String(photo._id));
      }
    }

    const cleanupFailed = failedIds.size;

    const deletableIds = trashedPhotos
      .filter(
        (photo) => !failedIds.has(String(photo._id))
      )
      .map((photo) => photo._id);

    const deletion = deletableIds.length > 0
      ? await Photo.deleteMany({
          _id: { $in: deletableIds },
          user: req.user.id,
          deletedAt: { $ne: null },
        })
      : { deletedCount: 0 };

    return res.status(200).json({
      success: true,
      message: cleanupFailed > 0
        ? "Trash emptied where possible. Some images could not be removed and remain in Trash."
        : "Trash emptied successfully.",
      deletedCount: deletion.deletedCount,
      cloudinaryCleanupFailed: cleanupFailed,
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// EDIT PHOTO
// ==========================================

router.patch("/:id", async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        message: "Invalid photo ID",
      });
    }

    const updates = {};

    if (req.body.title !== undefined) {
      const title = String(
        req.body.title
      ).trim();

      if (!title || title.length > 150) {
        return res.status(400).json({
          message: "Title must be 1–150 characters",
        });
      }

      updates.title = title;
    }

    if (req.body.album !== undefined) {
      const album = String(
        req.body.album
      ).trim();

      if (album.length > 100) {
        return res.status(400).json({
          message: "Album is too long",
        });
      }

      updates.album = album || "Uncategorized";
    }

    if (req.body.tags !== undefined) {
      updates.tags = normalizeTags(req.body.tags);
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: "No valid changes provided",
      });
    }

    const photo = await Photo.findOneAndUpdate(
      {
        _id: req.params.id,
        user: req.user.id,
        deletedAt: null,
      },
      { $set: updates },
      {
        new: true,
        runValidators: true,
      }
    ).select("-embedding");

    if (!photo) {
      return res.status(404).json({
        message: "Photo not found",
      });
    }

    return res.json({
      message: "Photo updated",
      photo,
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// BULK MOVE PHOTOS TO TRASH
// ==========================================

router.post("/bulk-delete", async (req, res, next) => {
  try {
    const { photoIds } = req.body;

    if (
      !Array.isArray(photoIds) ||
      photoIds.length === 0 ||
      photoIds.length > MAX_BULK_FILES
    ) {
      return res.status(400).json({
        success: false,
        message: `Select between 1 and ${MAX_BULK_FILES} photos.`,
      });
    }

    const uniqueIds = [...new Set(photoIds)];

    if (
      uniqueIds.some(
        (id) =>
          typeof id !== "string" ||
          !mongoose.Types.ObjectId.isValid(id)
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "One or more photo IDs are invalid.",
      });
    }

    const photos = await Photo.find({
      _id: { $in: uniqueIds },
      user: req.user.id,
      deletedAt: null,
    }).select("_id");

    if (photos.length !== uniqueIds.length) {
      return res.status(404).json({
        success: false,
        message: "Some selected photos were not found or are already in Trash.",
      });
    }

    const result = await Photo.updateMany(
      {
        _id: { $in: uniqueIds },
        user: req.user.id,
        deletedAt: null,
      },
      {
        $set: {
          deletedAt: new Date(),
        },
      }
    );

    return res.status(200).json({
      success: true,
      message: `${result.modifiedCount} photos moved to Trash.`,
      movedCount: result.modifiedCount,
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// DELETE ALBUM / CATEGORY
// Photos are retained in Uncategorized.
// ==========================================

router.delete("/albums/:albumName", async (req, res, next) => {
  try {
    const albumName = String(
      req.params.albumName || ""
    ).trim();

    if (!albumName || albumName.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Invalid album name.",
      });
    }

    if (albumName.toLowerCase() === "uncategorized") {
      return res.status(400).json({
        success: false,
        message: "The Uncategorized category cannot be deleted.",
      });
    }

    const result = await Photo.updateMany(
      {
        user: req.user.id,
        album: albumName,
        deletedAt: null,
      },
      {
        $set: {
          album: "Uncategorized",
        },
      }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Album not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Album deleted. Its photos were moved to Uncategorized.",
      movedPhotos: result.modifiedCount,
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// MOVE SINGLE PHOTO TO TRASH
// DELETE /api/photos/:id
// ==========================================

router.delete("/:id", async (req, res, next) => {
  try {
    const photoId = req.params.id;

    if (!mongoose.Types.ObjectId.isValid(photoId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid photo ID.",
      });
    }

    const photo = await Photo.findOneAndUpdate(
      {
        _id: photoId,
        user: req.user.id,
        deletedAt: null,
      },
      {
        $set: {
          deletedAt: new Date(),
        },
      },
      {
        new: true,
      }
    ).select("_id deletedAt");

    if (!photo) {
      return res.status(404).json({
        success: false,
        message: "Photo not found or already in Trash.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Photo moved to Trash.",
      photo,
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// FIND EXACT DUPLICATE PHOTOS
// GET /api/photos/duplicates
// Uses SHA-256 file hashes.
// ==========================================
router.get("/duplicates", async (req, res, next) => {
  try {
    const duplicateGroups = await Photo.aggregate([
      {
        $match: {
          user: new mongoose.Types.ObjectId(req.user.id),
          deletedAt: null,
          fileHash: {
            $exists: true,
            $nin: [null, ""],
          },
        },
      },
      {
        $group: {
          _id: "$fileHash",
          count: { $sum: 1 },
          photos: {
            $push: {
              _id: "$_id",
              title: "$title",
              album: "$album",
              imageUrl: "$imageUrl",
              publicId: "$publicId",
              fileHash: "$fileHash",
              createdAt: "$createdAt",
            },
          },
        },
      },
      {
        $match: {
          count: { $gt: 1 },
        },
      },
      {
        $sort: {
          count: -1,
        },
      },
    ]);

    const totalDuplicateGroups = duplicateGroups.length;

    const totalDuplicatePhotos = duplicateGroups.reduce(
      (total, group) => total + group.count,
      0
    );

    return res.status(200).json({
      success: true,
      totalDuplicateGroups,
      totalDuplicatePhotos,
      duplicateGroups,
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// AI SEARCH
// ==========================================



// ==========================================
// AI SEARCH
// GET /api/photos/ai-search?q=yellow%20car
// ==========================================

router.get("/ai-search", async (req, res, next) => {
  try {
    const AI_URL = process.env.AI_SERVICE_URL
  ? getAIServiceBaseUrl()
  : null;
    
    const CURRENT_MODEL_VERSION = "openclip-vit-b-32-laion2b";

    if (!AI_URL) {
      return res.status(503).json({
        success: false,
        message: "AI search is not enabled.",
      });
    }

    const query = String(req.query.q || "").trim();

    if (!query || query.length > 200) {
      return res.status(400).json({
        success: false,
        message: "Enter a search query (maximum 200 characters).",
      });
    }

    // Configurable minimum raw cosine similarity.
    // Initial value: 0.25. Tune against your own photo collection.
    const configuredThreshold = Number(
      process.env.AI_SEARCH_MIN_SIMILARITY ?? 0.25
    );

    const MIN_SIMILARITY = Number.isFinite(configuredThreshold)
      ? Math.min(1, Math.max(0, configuredThreshold))
      : 0.25;

    // Generate text embedding using the same OpenCLIP model.
    const aiResponse = await axios.post(
  `${AI_URL}/embed-text`,
  { query },
  {
    headers: {
      "Content-Type": "application/json",
      ...getAIServiceHeaders(),
    },
    timeout: 60000,
  }
);

    const queryVector = aiResponse.data?.embedding;
    const queryModelVersion = aiResponse.data?.modelVersion;

    if (
      !Array.isArray(queryVector) ||
      queryVector.length !== 512 ||
      !queryVector.every(Number.isFinite) ||
      queryModelVersion !== CURRENT_MODEL_VERSION
    ) {
      return res.status(502).json({
        success: false,
        message: "AI service returned an invalid or incompatible embedding.",
      });
    }

    // Only compare embeddings generated by the same model.
    const photos = await Photo.find({
      user: req.user.id,
      deletedAt: null,
      embeddingModelVersion: CURRENT_MODEL_VERSION,
      embedding: { $exists: true, $ne: [] },
    })
      .select("-__v")
      .lean();

    const normalizedQuery = query.toLowerCase();

    const queryTerms = normalizedQuery
      .split(/[^a-z0-9]+/)
      .filter((term) => term.length > 1);

    // Build searchable metadata for optional ranking adjustments.
    const getSearchableText = (photo) => {
      const objectText = Array.isArray(photo.detectedObjects)
        ? photo.detectedObjects
            .map((item) => {
              if (typeof item === "string") {
                return item;
              }

              if (item && typeof item === "object") {
                return [
                  item.name,
                  item.class,
                  item.label,
                  item.className,
                ]
                  .filter(Boolean)
                  .join(" ");
              }

              return "";
            })
            .join(" ")
        : "";

      const values = [
        photo.title,
        photo.aiCaption,
        ...(Array.isArray(photo.smartTags) ? photo.smartTags : []),
        ...(Array.isArray(photo.tags) ? photo.tags : []),
        objectText,
      ];

      return values
        .filter((value) => typeof value === "string")
        .join(" ")
        .toLowerCase();
    };

    const ranked = photos
      .map((photo) => {
        const vector = photo.embedding || [];

        if (
          vector.length !== queryVector.length ||
          !vector.every(Number.isFinite)
        ) {
          return null;
        }

        // Both vectors are normalized, so dot product is cosine similarity.
        const similarity = vector.reduce(
          (sum, value, index) =>
            sum + value * queryVector[index],
          0
        );

        // IMPORTANT:
        // Apply the visual similarity threshold BEFORE metadata boosts.
        // This prevents weak visual matches from being rescued by tags.
        if (
          !Number.isFinite(similarity) ||
          similarity < MIN_SIMILARITY
        ) {
          return null;
        }

        const searchableText = getSearchableText(photo);

        // Metadata is only a small ranking adjustment.
        let metadataBoost = 0;

        if (searchableText.includes(normalizedQuery)) {
          metadataBoost += 0.03;
        }

        const matchedTerms = queryTerms.filter((term) =>
          searchableText.includes(term)
        );

        if (queryTerms.length > 0) {
          metadataBoost +=
            (matchedTerms.length / queryTerms.length) * 0.02;
        }

        const finalScore = similarity + metadataBoost;

        // Never expose embedding vectors to the frontend.
        const {
          embedding,
          ...safePhoto
        } = photo;

        return {
          ...safePhoto,
          similarity: Number(similarity.toFixed(4)),
          relevanceScore: Number(finalScore.toFixed(4)),
          matchedTerms,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.relevanceScore - a.relevanceScore);

    const results = ranked.slice(0, 30);

    return res.status(200).json({
      success: true,
      query,
      count: results.length,
      modelVersion: CURRENT_MODEL_VERSION,
      photos: results,
    });
  } catch (error) {
    console.error("AI search error:", error.message);
    next(error);
  }
});



// ==========================================
// GENERATE EMBEDDING FOR EXISTING PHOTO
// ==========================================

router.post(
  "/:id/refresh-embedding",
  async (req, res, next) => {
    try {
      if (!process.env.AI_SERVICE_URL) {
        return res.status(503).json({
          success: false,
          message: "AI service is not configured.",
        });
      }

      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid photo ID.",
        });
      }

      const photo = await Photo.findOne({
        _id: req.params.id,
        user: req.user.id,
        deletedAt: null,
      });

      if (!photo) {
        return res.status(404).json({
          success: false,
          message: "Photo not found.",
        });
      }

      const response = await axios.get(
        photo.imageUrl,
        {
          responseType: "arraybuffer",
          timeout: 60000,
          maxContentLength: MAX_FILE_SIZE,
          maxBodyLength: MAX_FILE_SIZE,
        }
      );

      const buffer = Buffer.from(response.data);

      if (!buffer.length || buffer.length > MAX_FILE_SIZE) {
        return res.status(400).json({
          success: false,
          message: "Image size is invalid.",
        });
      }

      const contentType = String(
        response.headers["content-type"] || "image/jpeg"
      ).toLowerCase();

      if (!ALLOWED_TYPES.includes(contentType)) {
        return res.status(400).json({
          success: false,
          message: "Unsupported image format.",
        });
      }

      const embeddingResult = await createEmbedding(
  buffer,
  contentType
);

photo.embedding = embeddingResult.embedding;
photo.embeddingModelVersion = embeddingResult.modelVersion;
photo.aiProcessedAt = new Date();
photo.aiProcessingStatus = "completed";
photo.aiProcessingError = "";

      await photo.save();

      return res.status(200).json({
        success: true,
        message: "Embedding generated successfully.",
        photoId: photo._id,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// EXPORT ROUTER
// ==========================================

module.exports = router;