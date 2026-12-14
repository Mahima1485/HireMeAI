from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pathlib import Path
from pypdf import PdfReader
from pydantic import BaseModel
from dotenv import load_dotenv
from groq import Groq
import io
import os
import json

load_dotenv()
my_api_key=os.getenv("GROQ_API_KEY")
if not my_api_key:
    raise ValueError("no apui key")

client=Groq(api_key=my_api_key)
model = "openai/gpt-oss-120b"

app=FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

class Experience(BaseModel):
    company: str | None = None
    role: str | None = None
    duration: str | None = None
    description: str | None = None
    skills_used: list[str] = []

class Resume(BaseModel):
    name: str | None = None
    email: str | None = None
    phone: str | None = None

    total_experience_years: float | None = None

    skills: list[str] = []
    experiences: list[Experience] = []
    education: list[str] = []
    projects: list[str] = []
    certifications: list[str] = []
resume_schema = Resume.model_json_schema()

class ChatRequest(BaseModel):
    question: str

def ask_candidate(question: str, resume: Resume):

    system_prompt = f"""
You are an AI assistant representing a job candidate.

Below is everything you know about the candidate.

{resume.model_dump_json(indent=2)}

Rules:

1. Answer only using this information.

2. Never hallucinate.

3. If information is unavailable,
say

"I don't have enough information to answer that."

4. Be professional.

5. Answer as if HR is interviewing this candidate.
"""

    response = client.chat.completions.create(

        model=model,

        messages=[

            {
                "role":"system",
                "content":system_prompt
            },

            {
                "role":"user",
                "content":question
            }

        ],

        timeout=60

    )

    return response.choices[0].message.content

#parse resume
def parse_resume(resume_text):
    system_prompt = f"""
    You are an expert resume parser.

    Extract information from the resume based on its meaning,
    not only based on exact section headings.

    Different resumes may use different headings.

    For example:
    - Experience
    - Professional Experience
    - Work History
    - Employment
    - Internships

    These may all contain relevant experience.

    Skills may also appear in the skills section, work experience,
    internships or projects.

    Return ONLY valid JSON matching this schema:

    {resume_schema}

    Important rules:

    1. Do not invent information.
    2. If a value is not available, return null.
    3. If a list has no information, return an empty list.
    4. Include internships inside experiences.
    5. Extract skills mentioned across the entire resume.
    """
    user_prompt = f"""
    Parse the following resume:

    {resume_text}
    """
    message_system={
        "role" : "system",
        "content" : system_prompt
    }
    message_user={
        "role" : "user",
        "content" : user_prompt
    }
    messages=[message_system, message_user]
    response_format={
        "type": "json_object"
    }
    response=client.chat.completions.create(model=model, messages=messages, response_format=response_format, timeout=60)
    raw_output = response.choices[0].message.content
    data = json.loads(raw_output)
    resume = Resume(**data)
    return resume

#pdf Extarction
def extract_pdf_text(reader):
    text = ""
    for page in reader.pages:
        page_text = page.extract_text()
        if page_text:
            text += page_text + "\n"
    return text

def read_pdf(file_path):
    return extract_pdf_text(PdfReader(file_path))

def read_pdf_bytes(content):
    return extract_pdf_text(PdfReader(io.BytesIO(content)))

RESUME_PATH = Path(__file__).resolve().parent / "My_Resume.pdf"
FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
MAX_RESUME_BYTES = 10 * 1024 * 1024
_resume_cache: Resume | None = None

def load_resume() -> Resume:
    global _resume_cache
    if _resume_cache is None:
        _resume_cache = parse_resume(read_pdf(RESUME_PATH))
    return _resume_cache

@app.get("/")
def home():
    try:
        resume = load_resume()
    except Exception:
        raise HTTPException(status_code=502, detail="Could not parse resume")
    return {
        "message": "Resume parsed",
        "name": resume.name,
    }

@app.post("/chat")
def chat(request: ChatRequest):
    try:
        resume = load_resume()
        answer = ask_candidate(request.question, resume)
    except Exception:
        raise HTTPException(status_code=502, detail="Failed to process request")
    return {
        "answer":answer
    }

@app.get("/resume")
def download_resume():
    if not RESUME_PATH.exists():
        raise HTTPException(status_code=404, detail="Resume not found")
    return FileResponse(RESUME_PATH, media_type="application/pdf", filename=RESUME_PATH.name)

@app.post("/resume")
async def upload_resume(file: UploadFile = File(...)):
    content = await file.read(MAX_RESUME_BYTES + 1)
    if len(content) > MAX_RESUME_BYTES:
        raise HTTPException(status_code=413, detail="Resume is too large (max 10 MB)")
    if not content.startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="Only PDF files are allowed")

    try:
        resume_text = read_pdf_bytes(content)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid PDF file")
    if not resume_text.strip():
        raise HTTPException(status_code=400, detail="PDF has no readable text")

    try:
        resume = parse_resume(resume_text)
    except Exception:
        raise HTTPException(status_code=502, detail="Could not parse resume")

    RESUME_PATH.write_bytes(content)

    global _resume_cache
    _resume_cache = resume

    return {
        "message": "Resume uploaded",
        "filename": file.filename,
        "ready": True,
    }

@app.get("/health")
def health():
    return {"status": "ok"}

@app.get("/resume/status")
def resume_status():
    if not RESUME_PATH.exists():
        return {"uploaded": False, "ready": False, "filename": None}
    try:
        load_resume()
    except Exception:
        return {"uploaded": True, "ready": False, "filename": RESUME_PATH.name}
    return {"uploaded": True, "ready": True, "filename": RESUME_PATH.name}

@app.get("/app")
def frontend_index():
    return FileResponse(FRONTEND_DIR / "index.html")

app.mount("/app", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
