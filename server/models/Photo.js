const mongoose = require("mongoose");

const detectedObjectSchema = new mongoose.Schema(
  {
    label: {
      type: String,
      required: true,
      trim: true,
    },
    confidence: {
      type: Number,
      min: 0,
      max: 1,
      required: true,
    },
    boundingBox: {
      x: { type: Number, min: 0, max: 1, required: true },
      y: { type: Number, min: 0, max: 1, required: true },
      width: { type: Number, min: 0, max: 1, required: true },
      height: { type: Number, min: 0, max: 1, required: true },
    },
    colors: {
      type: [String],
      default: [],
    },
  },
  { _id: false }
);

const photoSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    imageUrl: {
      type: String,
      required: true,
    },

    publicId: {
      type: String,
      required: true,
    },

    album: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "Uncategorized",
    },

    // User-created tags
    tags: {
      type: [String],
      default: [],
    },

    // AI-generated tags (kept separate from user tags)
    
smartTags: {
  type: [String],
  default: [],
  set: (tags) => [
    ...new Set(
      (Array.isArray(tags) ? tags : [])
        .map((tag) => String(tag).trim().toLowerCase())
        .filter(Boolean)
    ),
  ],
},


    // SHA-256 exact duplicate detection
    fileHash: {
      type: String,
      lowercase: true,
      trim: true,
      match: /^[a-f0-9]{64}$/,
      default: undefined,
    },

    // OpenCLIP image embedding
    embedding: {
      type: [Number],
      default: undefined,
    },

    // AI-generated caption
    aiCaption: {
      type: String,
      default: "",
      maxlength: 1000,
    },

    // YOLO detected objects
    detectedObjects: {
      type: [detectedObjectSchema],
      default: [],
    },

    detectedAttributes: {
      type: [String],
      default: [],
    },

    embeddingModelVersion: {
      type: String,
      default: "",
    },

    aiModelVersion: {
      type: String,
      default: "",
    },

    aiProcessingStatus: {
      type: String,
      enum: [
        "not_started",
        "pending",
        "processing",
        "completed",
        "failed",
      ],
      default: "not_started",
    },

    aiProcessedAt: {
      type: Date,
      default: null,
    },

    aiProcessingError: {
      type: String,
      default: "",
      maxlength: 500,
    },

    

    takenAt: {
      type: Date,
      default: null,
    },

    isFavorite: {
      type: Boolean,
      default: false,
    },

    deletedAt: {
      type: Date,
      default: null,
    },

    
  },
  {
    timestamps: true,
  }
  
);

// Database indexes

photoSchema.index({
  user: 1,
  createdAt: -1,
});

photoSchema.index({
  user: 1,
  album: 1,
});

photoSchema.index({
  user: 1,
  tags: 1,
});

photoSchema.index({
  user: 1,
  smartTags: 1,
  deletedAt: 1,
});

photoSchema.index({
  user: 1,
  isFavorite: 1,
});

photoSchema.index({
  user: 1,
  deletedAt: 1,
  createdAt: -1,
});

photoSchema.index({
  user: 1,
  aiProcessingStatus: 1,
});

// Exact duplicate detection index
photoSchema.index({
  user: 1,
  fileHash: 1,
  deletedAt: 1,
});

module.exports = mongoose.model("Photo", photoSchema);