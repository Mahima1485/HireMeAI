<div align="center">

# HireMeAI

### AI Resume Interview Assistant

An AI interview assistant that reads a candidate's PDF resume and answers
recruiter-style questions grounded only in that resume.

![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Groq](https://img.shields.io/badge/AI-Groq-F55036)
![Frontend](https://img.shields.io/badge/Frontend-HTML%20%7C%20CSS%20%7C%20JS-yellow)
![Build](https://img.shields.io/badge/build-none%20required-brightgreen)

</div>

<p align="center">
  <img src="docs/hiremeai-light.png" width="49%" alt="HireMeAI light theme">
  <img src="docs/hiremeai-dark.png" width="49%" alt="HireMeAI dark theme">
</p>

## Overview

HireMeAI is a small full-stack project built with FastAPI and vanilla
JavaScript. A recruiter uploads a candidate's PDF resume, the backend extracts
its text with PyPDF and converts it into structured Pydantic data with Groq,
and the chat assistant answers interview questions using only that information.

The frontend is served by FastAPI, so the complete application runs from one
URL. There is no Node.js, npm, React or build step.

## Features

- Upload or drag-and-drop a PDF resume (maximum 10 MB).
- The resume is parsed and validated before it is accepted as ready.
- Download the currently active resume.
- Ask questions through a chat interface grounded in the resume.
- Seven suggested HR interview questions.
- Safe Markdown rendering for AI answers: bold, lists, links and paragraphs.
- Light and dark themes with `localStorage` persistence.
- New Chat and Clear Chat actions that keep the resume loaded.
- Responsive layout with a collapsible mobile sidebar.
- Health and resume-status endpoints for reliable UI states.

## How It Works

```text
PDF upload
    |
    v
PyPDF text extraction
    |
    v
Groq structured resume parsing
    |
    v
Pydantic Resume model (cached in memory)
    |
    v
Groq chat answer -> frontend
```

1. The user uploads a PDF from the sidebar.
2. `POST /resume` validates the file, extracts its text and parses it.
3. The parsed `Resume` object is cached in memory.
4. The chat UI sends questions to `POST /chat`.
5. Groq generates an answer using only the cached resume data.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Backend | FastAPI, Uvicorn |
| AI | Groq (`openai/gpt-oss-120b`) |
| Data models | Pydantic |
| PDF extraction | PyPDF |
| Frontend | HTML5, CSS3, vanilla JavaScript |
| Icons | Inline SVG and emoji |
| Config | `python-dotenv` |

## Project Structure

```text
hiremeai/
|-- backend/
|   |-- main.py              # FastAPI app, parsing, Groq integration and routes
|   `-- My_Resume.pdf        # Active candidate resume
|-- frontend/
|   |-- index.html           # Single-page UI
|   |-- styles.css           # Light/dark themes and responsive layout
|   `-- app.js               # Chat, upload, download, status and theme logic
|-- docs/
|   |-- hiremeai-light.png   # README preview
|   `-- hiremeai-dark.png    # README preview
|-- src/hiremeai/__init__.py # Package placeholder
|-- pyproject.toml
|-- README.md
|-- .gitignore
`-- .env                     # Private API key (never commit)
```

## Quick Start

### Prerequisites

- Python 3.13+
- [uv](https://docs.astral.sh/uv/)
- A [Groq API key](https://console.groq.com/)
- A PDF resume

### 1. Clone the repository

```bash
git clone <your-repository-url>
cd hiremeai
```

### 2. Create the environment file

Create a `.env` file in the project root:

```env
GROQ_API_KEY=your_groq_api_key
```

`.env` is already excluded by `.gitignore`. Never commit it.

### 3. Install dependencies

```bash
uv sync
```

### 4. Run the application

```bash
uv run uvicorn backend.main:app --reload
```

### 5. Open the app

```text
http://127.0.0.1:8000/app
```

Interactive API documentation is available at:

```text
http://127.0.0.1:8000/docs
```

You can also place a resume at `backend/My_Resume.pdf` before starting. If you
upload one through the UI, it replaces the active resume.

## Usage

1. Open the app and wait for the sidebar status to show **Resume loaded**.
2. Drag a PDF onto the drop area or click **Add New Resume**.
3. Ask a question with the composer or click a suggested question.
4. Use **New Chat** to start over without removing the resume.
5. Download the active resume with **Download Resume**.
6. Toggle light/dark mode with the theme button.

The backend answers every question independently. It does not keep multi-turn
conversation memory.

## API Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Parse the active resume and return a basic status |
| `GET` | `/health` | Backend health check |
| `GET` | `/resume/status` | Upload/ready state and active filename |
| `POST` | `/resume` | Upload a replacement PDF (multipart field: `file`) |
| `GET` | `/resume` | Download the active resume PDF |
| `POST` | `/chat` | Ask a question about the resume |
| `GET` | `/app` | Serve the frontend |

### Chat request

```json
{
  "question": "What are the candidate's technical skills?"
}
```

### Chat response

```json
{
  "answer": "The candidate's technical skills include..."
}
```

### Upload example

```bash
curl -X POST http://127.0.0.1:8000/resume \
  -F "file=@path/to/resume.pdf"
```

### Resume status

```bash
curl http://127.0.0.1:8000/resume/status
```

```json
{
  "uploaded": true,
  "ready": true,
  "filename": "My_Resume.pdf"
}
```

## Configuration

| Variable | Required | Description |
| --- | --- | --- |
| `GROQ_API_KEY` | Yes | Groq API key used for resume parsing and chat |

## Security Notes

- The Groq API key stays on the server and is never sent to the browser.
- `.env` is ignored by Git.
- Uploads are checked for a PDF signature, readable text and a 10 MB size limit.
- Markdown output is escaped before rendering to reduce XSS risk.
- Resume contents are not returned to the frontend or stored in `localStorage`.
- Only the theme preference is stored in the browser.
- The included `backend/My_Resume.pdf` is fictional sample data and can be
  replaced with any PDF resume.

## Limitations

- One active resume at a time.
- No authentication or multi-user support.
- Chat answers are independent; there is no conversational memory.
- The parsed resume cache is in memory and resets when the server restarts.
- Groq must be reachable and the API key must have available quota.
- Uploaded resumes are limited to 10 MB.

## Tested Flows

- Backend starts and `/health` returns `{"status": "ok"}`.
- Frontend, CSS and JavaScript assets load through `/app`.
- Resume status, valid upload and invalid PDF handling.
- Resume download with the correct filename.
- Real Groq chat request and Markdown response rendering in the UI.
- New Chat and Clear Chat keep the resume loaded.
- Theme toggle persists after a page reload.
- Desktop and mobile layouts.
- No API keys are present in frontend files.

## Roadmap

- Multiple candidate resumes with an active selection.
- Optional conversation memory.
- Streaming AI responses.
- Authentication for recruiter accounts.

## Author

**Mahima Patle**

Built as a college mini-project using FastAPI, Groq and vanilla JavaScript.
