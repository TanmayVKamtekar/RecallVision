# RecallVision -- AI-Powered Image Storage & Smart Search

RecallVision is a full-stack image storage and discovery application. It
allows users to upload and manage images, while a separate Python AI
service analyses images and generates embeddings that can support
semantic search.

> **Project status:** Local development setup. The React frontend,
> Node.js backend, and Python AI service run locally. MongoDB Atlas and
> Cloudinary are external cloud services. The AI service is not a
> permanently hosted public service.

## Table of Contents

-   [Features](#features)
-   [Technology Stack](#technology-stack)
-   [Architecture](#architecture)
-   [How AI Processing Works](#how-ai-processing-works)
-   [Prerequisites](#prerequisites)
-   [Project Structure](#project-structure)
-   [Installation](#installation)
-   [Environment Configuration](#environment-configuration)
-   [Run the Project](#run-the-project)
-   [Local URLs](#local-urls)
-   [Troubleshooting](#troubleshooting)
-   [Security Notes](#security-notes)
-   [Future Improvements](#future-improvements)

## Features

-   User authentication through the backend.
-   Image upload and image storage using Cloudinary.
-   Image and user metadata stored in MongoDB Atlas.
-   AI-generated image captions using BLIP.
-   Object detection using YOLO11n.
-   Dominant colour estimation for detected objects.
-   Image embeddings generated with OpenCLIP.
-   Text embeddings generated with OpenCLIP for semantic-search
    workflows.
-   Separate frontend, backend, and AI-service layers.

Only describe a feature as complete in a project demonstration after
testing its complete user workflow.

## Technology Stack

  -----------------------------------------------------------------------------------------
  Layer                   Technology                                Purpose
  ----------------------- ----------------------------------------- -----------------------
  Frontend                React.js                                  User interface

  Styling                 Tailwind CSS                              Responsive styling

  Build tool              Vite                                      Frontend development
                                                                    and build

  Backend runtime         Node.js                                   Server-side JavaScript

  Backend framework       Express.js                                REST API

  Database                MongoDB Atlas                             User and image metadata

  Image storage           Cloudinary                                Uploaded image files

  AI language             Python                                    Image and text
                                                                    inference

  AI API framework        FastAPI                                   HTTP endpoints for AI
                                                                    operations

  Image embeddings        OpenCLIP (ViT-B-32)                       Image and text vector
                                                                    embeddings

  Image captioning        BLIP                                      Image descriptions
                          (Salesforce/blip-image-captioning-base)   

  Object detection        Ultralytics YOLO11n                       Object detection

  AI libraries            PyTorch, Transformers, Pillow, NumPy      Model inference and
                                                                    image processing
  -----------------------------------------------------------------------------------------

## Architecture

``` text
                         USER
                          |
                          v
                React + Tailwind + Vite
                   localhost:5173
                          |
                          v
                 Node.js + Express
                   localhost:5000
                    /           \
                   v             v
             MongoDB Atlas    Cloudinary
             Metadata         Image files
                   |
                   | HTTP request with
                   | x-ai-service-token
                   v
              Python + FastAPI
                 localhost:8000
                   |
          +--------+---------+
          |        |         |
          v        v         v
       OpenCLIP   BLIP     YOLO11n
       Embeddings Captions Object detection
```

The frontend and backend communicate through the application's
configured API URL. The Node.js backend calls the local FastAPI service
using `AI_SERVICE_URL`. MongoDB Atlas and Cloudinary remain cloud
services and require internet access.

## How AI Processing Works

1.  A user uploads an image through the React frontend.
2.  The Node.js backend handles the request and stores the image using
    Cloudinary.
3.  Image metadata is stored in MongoDB Atlas.
4.  The backend sends the image to the Python AI service.
5.  OpenCLIP generates a normalized image embedding.
6.  BLIP generates an image caption.
7.  YOLO11n detects objects in the image.
8.  The AI service estimates a dominant colour for each detected object.
9.  The backend stores the returned AI information with the photo
    record, according to the application's implementation.

The AI service also exposes a text-embedding endpoint. A complete
semantic-search experience requires the backend to compare text
embeddings with stored image embeddings.

## Prerequisites

Install the following before running the project:

-   Node.js and npm.
-   Python compatible with the installed AI dependencies.
-   Git (optional, for source control).
-   A MongoDB Atlas database and connection string.
-   A Cloudinary account and credentials.
-   Internet access for database/storage services and initial model
    downloads.

The AI models run on the local machine using CPU in the current
configuration. First-time model downloads may take time and require disk
space.

## Project Structure

The exact filenames may vary depending on the current repository. The
main folders are:

``` text
RecallVision/
├── client/                 # React + Vite frontend
├── server/                 # Node.js + Express backend
└── ai-service/             # Python + FastAPI AI service
    ├── main.py
    ├── requirements.txt
    ├── .env
    └── .venv/              # Python virtual environment (local)
```

## Installation

Clone or open the project repository, then install the dependencies for
each service.

### 1. Frontend

``` powershell
cd client
npm install
```

### 2. Backend

``` powershell
cd server
npm install
```

### 3. Python AI service

``` powershell
cd ai-service

python -m venv .venv
.\.venv\Scripts\Activate.ps1

pip install -r requirements.txt
pip install python-dotenv
```

If PowerShell blocks virtual-environment activation, use this command
for the current terminal session, then activate again:

``` powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

## Environment Configuration

Create local `.env` files. Never commit real credentials to Git.

### `ai-service/.env`

``` env
AI_SERVICE_TOKEN=REPLACE_WITH_YOUR_RANDOM_SECRET
```

The Python service loads this file using `python-dotenv`. The token is
used to authenticate requests to protected AI endpoints.

### `server/.env`

``` env
AI_SERVICE_URL=http://localhost:8000
AI_SERVICE_TOKEN=REPLACE_WITH_THE_EXACT_SAME_SECRET
```

The value of `AI_SERVICE_TOKEN` must be identical in both files. Do not
add quotes around values unless your application's configuration
specifically requires them.

The backend also needs its existing MongoDB, Cloudinary, authentication,
and other application environment variables. Use the variable names
expected by the current backend code and configure them in
`server/.env`; do not replace them with guessed names.

If the backend uses `dotenv`, ensure it loads the environment file at
startup (for example, `require("dotenv").config()` at the entry point).

## Run the Project

Run each service in a separate VS Code terminal. Start the AI service
first, then the backend, then the frontend.

### Terminal 1 -- Python AI service

``` powershell
cd ai-service
.\.venv\Scripts\Activate.ps1
uvicorn main:app --host 0.0.0.0 --port 8000
```

Wait until model loading finishes and the application reports that
startup is complete.

### Terminal 2 -- Node.js backend

``` powershell
cd server
npm start
```

Use the start script defined in `server/package.json`. If the project
uses a different development script, use the script configured there.

### Terminal 3 -- React frontend

``` powershell
cd client
npm run dev
```

Open the Vite development URL printed in the terminal, usually:

`http://localhost:5173`

## Local URLs

  Service                   URL
  ------------------------- ------------------------------
  React frontend            http://localhost:5173
  Node.js backend           http://localhost:5000
  Python AI service         http://localhost:8000
  AI service health check   http://localhost:8000/health

The backend port is determined by the backend configuration. If it is
not `5000`, use the port shown in the backend startup log.

## AI Service Endpoints

The Python FastAPI service currently provides these endpoints:

  Method   Endpoint           Purpose
  -------- ------------------ -----------------------------------------
  GET      `/`                Service information
  GET      `/health`          AI model health status
  POST     `/embed-image`     Generate an image embedding
  POST     `/embed-text`      Generate a text embedding
  POST     `/analyze-image`   Generate a caption and detected objects

Protected endpoints require the `x-ai-service-token` HTTP header. The
`/` and `/health` routes are exempt from this authentication middleware
in the current implementation.

For `/embed-image` and `/analyze-image`, send an image as multipart form
data using the field name `file`. The `/embed-text` endpoint accepts
JSON with a `query` string.

## Troubleshooting

### 503 -- AI service authentication is not configured

This response means the Python process did not load `AI_SERVICE_TOKEN`.

-   Confirm `ai-service/.env` exists beside `main.py`.
-   Confirm it contains a non-empty `AI_SERVICE_TOKEN`.
-   Confirm `python-dotenv` is installed.
-   Restart Uvicorn after changing `.env`.
-   Check that the updated `main.py` loads `.env` before reading the
    token.

### 401 -- Unauthorized AI service request

This means the backend sent a missing or incorrect token.

-   Compare the token values in `ai-service/.env` and `server/.env`
    locally.
-   Ensure the backend loads `server/.env`.
-   Restart both Python and Node.js after changing either token.
-   Never paste the token into screenshots, chat messages, or logs.

### Connection refused on port 8000

-   Confirm Uvicorn is running.
-   Check that it is listening on port `8000`.
-   Open `http://localhost:8000/health`.

### AI models take a long time to load

The models may need to download on first startup. CPU inference can also
be slow on a laptop. Wait for the startup-complete message before
uploading images.

### MongoDB connection error

Check the MongoDB Atlas connection string, database user permissions,
network access configuration, and internet connection.

### Cloudinary upload error

Check the Cloudinary credentials and the backend's upload configuration.
Do not expose API secrets in the frontend.

### Port already in use

Stop the process already using the port or change the port consistently
in the service configuration and the URLs used by other services.

## Security Notes

-   Keep `.env` files out of Git.
-   Add `.env`, `**/.env`, `.venv/`, and `__pycache__/` to `.gitignore`.
-   Never expose `AI_SERVICE_TOKEN`, MongoDB credentials, Cloudinary
    secrets, or JWT secrets in frontend code.
-   Use a strong random AI service token and the same value in the
    Python and Node.js environments.
-   Do not log secret values.
-   The current local AI setup is intended for development and
    demonstration, not as a public production deployment.

## Future Improvements

-   Host the Python AI service on a reliable server for continuous
    availability.
-   Add a stable production service-to-service network connection and
    secret management.
-   Add retry and reprocessing support for images whose AI analysis
    fails.
-   Add monitoring and structured error reporting for AI requests.
-   Evaluate image-search quality and optimize embedding storage and
    similarity queries.
-   Add automated tests for upload, authentication, AI analysis, and
    search workflows.

## Author

**RecallVision** -- MCA Capstone Project

Add your name, team members, institution, repository URL, and project
screenshots here before publishing the repository README.
