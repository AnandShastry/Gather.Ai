from typing import Literal
from pydantic import BaseModel, Field

class Login(BaseModel):
    email: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=256)

class NewUser(Login):
    password: str = Field(min_length=12, max_length=256)
    role: Literal['admin', 'member'] = 'member'

class PasswordChange(BaseModel):
    current_password: str = Field(max_length=256)
    new_password: str = Field(min_length=12, max_length=256)

class Settings(BaseModel):
    whisper_model: str = Field(default='small', pattern=r'^[\w./:-]{1,160}$')
    llm_model: str = Field(default='qwen2.5:3b', pattern=r'^[\w.:-]{1,120}$')
    embedding_model: str = Field(default='nomic-embed-text', pattern=r'^[\w.:-]{1,120}$')
    embeddings_enabled: bool = False
    diarization: Literal['manual', 'pyannote'] = 'manual'
    retention_days: int = Field(default=0, ge=0, le=36500)

class SegmentEdit(BaseModel):
    text: str = Field(min_length=1, max_length=10000)
    speaker: str = Field(min_length=1, max_length=80)

class SpeakerEdit(BaseModel):
    key: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=120)

class ActionEdit(BaseModel):
    completed: bool

class TemplateInput(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    prompt: str = Field(min_length=1, max_length=4000)

class Evidence(BaseModel):
    text: str = Field(max_length=2000)
    segment_id: str
    quote: str = Field(min_length=1, max_length=3000)

class ExtractedAction(Evidence):
    owner: str = Field(default='unspecified', max_length=240)
    deadline: str = Field(default='unspecified', max_length=240)

class Intelligence(BaseModel):
    executive_summary: str = Field(min_length=1, max_length=6000)
    detailed_notes: list[Evidence] = Field(default_factory=list)
    key_points: list[Evidence] = Field(default_factory=list)
    decisions: list[Evidence] = Field(default_factory=list)
    actions: list[ExtractedAction] = Field(default_factory=list)
    open_questions: list[Evidence] = Field(default_factory=list)
    risks_dependencies: list[Evidence] = Field(default_factory=list)
    requirements: list[Evidence] = Field(default_factory=list)
    follow_ups: list[Evidence] = Field(default_factory=list)
    topics: list[str] = Field(default_factory=list)
