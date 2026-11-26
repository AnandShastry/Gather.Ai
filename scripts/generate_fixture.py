from pathlib import Path
import wave
path = Path(__file__).resolve().parents[1] / 'fixtures' / 'silence.wav'
with wave.open(str(path), 'wb') as output:
    output.setnchannels(1)
    output.setsampwidth(2)
    output.setframerate(16000)
    output.writeframes(b'\x00\x00' * 16000)
print(path)
