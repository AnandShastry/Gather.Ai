from functools import lru_cache
from .media import MediaError
from ..config import config

@lru_cache(maxsize=1)
def model(name):
    import onnxruntime
    onnxruntime.disable_telemetry_events()
    from faster_whisper import WhisperModel
    return WhisperModel(name, device=config.whisper_device, compute_type=config.whisper_compute_type, download_root=str(config.models_dir / 'whisper'))

def transcribe(path, name, progress):
    stream, info = model(name).transcribe(str(path), vad_filter=True, beam_size=5)
    segments = []
    for item in stream:
        if item.text.strip():
            segments.append({'start': item.start, 'end': item.end, 'text': item.text.strip(), 'speaker': 'UNASSIGNED'})
        progress(min(64, 15 + int(49 * item.end / max(info.duration, 1))))
    if not segments:
        raise MediaError('No speech detected. Check the recording or select a different transcription model.')
    return segments, info.language


def diarize(path, segments):
    try:
        import torch
        import soundfile as sf
        from pyannote.audio import Pipeline
    except ImportError as exc:
        raise RuntimeError('Automatic diarization requires the pyannote worker image. See installation instructions.') from exc
    pipeline = Pipeline.from_pretrained(config.diarization_model, token=config.hf_token or None)
    waveform, rate = sf.read(str(path), dtype='float32', always_2d=True)
    result = pipeline({'waveform': torch.from_numpy(waveform.T.copy()), 'sample_rate': rate})
    annotation = result.exclusive_speaker_diarization
    turns = [(turn.start, turn.end, speaker) for turn, _, speaker in annotation.itertracks(yield_label=True)]
    for segment in segments:
        overlaps = [(max(0, min(segment['end'], end) - max(segment['start'], start)), speaker) for start, end, speaker in turns]
        best = max(overlaps, default=(0, 'UNASSIGNED'))
        segment['speaker'] = best[1] if best[0] > 0 else 'UNASSIGNED'
    return segments
