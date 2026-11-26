import shutil
from pathlib import Path
import pytest
from app.services.media import inspect_media, normalize, MediaError

pytestmark=pytest.mark.skipif(not shutil.which('ffmpeg') or not shutil.which('ffprobe'),reason='FFmpeg/FFprobe not installed')
FIXTURE=Path(__file__).parents[2]/'fixtures/jfk.wav'

def test_real_normalization(tmp_path):
    duration=normalize(FIXTURE,tmp_path/'normalized.wav',60)
    assert 10 < duration < 12
    assert inspect_media(tmp_path/'normalized.wav',60)==duration

def test_real_duration_limit():
    with pytest.raises(MediaError,match='maximum duration'):
        inspect_media(FIXTURE,1)

def test_disguised_playlist_rejected(tmp_path):
    path=tmp_path/'disguised.wav'
    path.write_text('#EXTM3U\nhttps://example.invalid/recording')
    with pytest.raises(MediaError,match='Invalid or unreadable'):
        inspect_media(path,60)
