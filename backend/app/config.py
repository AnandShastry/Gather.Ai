from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

class Config(BaseSettings):
    model_config = SettingsConfigDict(env_file='.env', extra='ignore')
    database_url: str = 'postgresql+psycopg://meeting:meeting@db/meeting'
    redis_url: str = 'redis://redis:6379/0'
    media_dir: Path = Path('/data/media')
    models_dir: Path = Path('/data/models')
    secrets_dir: Path = Path('/data/secrets')
    ollama_url: str = 'http://ollama:11434'
    admin_email: str = 'admin@localhost'
    admin_password: str = ''
    cookie_secure: bool = False
    public_origin: str = 'http://localhost:8080'
    max_upload_mb: int = 1024
    max_duration_seconds: int = 14400
    whisper_device: str = 'cpu'
    whisper_compute_type: str = 'int8'
    hf_token: str = ''
    diarization_model: str = 'pyannote/speaker-diarization-community-1'
    lease_seconds: int = 21600

config = Config()
