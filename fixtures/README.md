# Synthetic test fixtures
`transcript.json` is invented test data, not a real recording or benchmark. It exercises explicit decision/action evidence, absent information, Hindi Unicode, timestamp formatting and silence intervals.

Run `python scripts/generate_fixture.py` to create a one-second silent WAV for invalid/no-speech media tests. It is intentionally not a transcription acceptance sample. To validate actual speech recognition, supply a consented recording and manually compare language, text and speaker labels; the automated smoke script does not establish transcription quality.

`jfk.wav` is an 11-second historical speech excerpt converted from the OpenAI Whisper test fixture at https://github.com/openai/whisper/blob/main/tests/jfk.flac (repository MIT license: https://github.com/openai/whisper/blob/main/LICENSE). It contains John F. Kennedy's “ask not” sentence from his 1961 inaugural address, a public US federal government speech. It is a single-speaker English ASR smoke sample, not a meeting/diarization accuracy benchmark. It does not correspond to the invented transcript.json.
