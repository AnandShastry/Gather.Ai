import json
import subprocess
from pathlib import Path

class MediaError(ValueError):
    pass

def inspect_media(path: Path, max_duration: int) -> float:
    try:
        result = subprocess.run(['ffprobe', '-v', 'error', '-protocol_whitelist', 'file,pipe', '-format_whitelist', 'wav,mp3,mov,matroska,webm', '-show_format', '-show_streams', '-of', 'json', str(path)], capture_output=True, text=True, timeout=30, check=True)
        info = json.loads(result.stdout)
        if not any(s['codec_type'] == 'audio' for s in info['streams']):
            raise MediaError('Recording has no audio track')
        duration = float(info['format'].get('duration', 0))
        if duration > max_duration:
            raise MediaError('Recording exceeds maximum duration')
        return duration
    except (subprocess.SubprocessError, KeyError, json.JSONDecodeError) as exc:
        raise MediaError('Invalid or unreadable media') from exc


def normalize(source: Path, destination: Path, max_duration: int) -> float:
    inspect_media(source, max_duration)
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-protocol_whitelist', 'file,pipe', '-format_whitelist', 'wav,mp3,mov,matroska,webm', '-i', str(source), '-map', '0:a:0', '-vn', '-ac', '1', '-ar', '16000', '-t', str(max_duration + 1), str(destination)], check=True, capture_output=True, timeout=900)
    duration = inspect_media(destination, max_duration)
    if duration <= 0:
        raise MediaError('Recording is empty')
    return duration
