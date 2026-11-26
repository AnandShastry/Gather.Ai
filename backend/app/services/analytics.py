from collections import defaultdict

def union_duration(intervals):
    total, last_end = 0.0, 0.0
    for start, end in sorted(intervals):
        total += max(0, end - max(start, last_end))
        last_end = max(last_end, end)
    return total


def analytics(segments, duration):
    groups = defaultdict(list)
    intervals = []
    for s in segments:
        span = (max(0, s['start']), min(duration, s['end']))
        if span[1] > span[0]:
            groups[s['speaker']].append(span)
            intervals.append(span)
    times = {name: union_duration(spans) for name, spans in groups.items()}
    total = sum(times.values())
    speaking = union_duration(intervals)
    return {'duration': duration, 'speech_seconds': speaking, 'silence_seconds': max(0, duration - speaking),
            'speakers': [{'speaker': name, 'seconds': value, 'percentage': round(100 * value / total, 1) if total else 0} for name, value in times.items()],
            'method': 'Estimates from ASR segment intervals, not word-level voice activity; overlaps and pauses reduce accuracy.'}
