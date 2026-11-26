import csv
import io
import json
from xml.sax.saxutils import escape


def stamp(seconds, sep='.'):
    ms = max(0, round(seconds * 1000))
    hours, ms = divmod(ms, 3600000)
    minutes, ms = divmod(ms, 60000)
    seconds, ms = divmod(ms, 1000)
    return f'{hours:02}:{minutes:02}:{seconds:02}{sep}{ms:03}'


def neutralize(value):
    text = str(value)
    return "'" + text if (text.startswith(('\t', '\r', '\n')) or text.lstrip().startswith(('=', '+', '-', '@'))) else text


def notes(data):
    lines = [data['title'], '', 'AI draft — review against the transcript.', data['summary'].get('executive_summary', '')]
    if data.get('summary_stale'):
        lines += ['WARNING: Transcript edited after generation; derived notes and actions may be stale.']
    for key in ('detailed_notes', 'key_points', 'decisions', 'open_questions', 'risks_dependencies', 'requirements', 'follow_ups'):
        lines += ['', key.replace('_', ' ').title()]
        for item in data['summary'].get(key, []):
            lines += [f"• {item['text']} [{stamp(item['timestamp'])}]", f"  Evidence: {item['quote']}"]
    lines += ['', 'Action items']
    for item in data['actions']:
        lines += [f"• {item['text']} | {item['owner']} | {item['deadline']} | {'Done' if item['completed'] else 'Open'} [{stamp(item['timestamp'])}]"]
    return lines


def export_meeting(data, fmt):
    segments = data['segments']
    if fmt == 'json':
        return json.dumps(data, ensure_ascii=False, indent=2).encode(), 'application/json'
    if fmt in ('srt', 'vtt'):
        blocks = ['WEBVTT\n'] if fmt == 'vtt' else []
        for i, segment in enumerate(segments, 1):
            # Prevent user edits from injecting additional subtitle cues/markup.
            body = ' '.join(segment['text'].splitlines()).replace('-->', '→')
            if fmt == 'vtt':
                body = escape(body)
            sep = ',' if fmt == 'srt' else '.'
            blocks.append(f"{i}\n{stamp(segment['start'], sep)} --> {stamp(segment['end'], sep)}\n{body}\n")
        return '\n'.join(blocks).encode(), 'text/vtt' if fmt == 'vtt' else 'application/x-subrip'
    if fmt == 'txt':
        text = '\n'.join(f"[{stamp(s['start'])}] {data['speakers'].get(s['speaker'], s['speaker'])}: {s['text']}" for s in segments)
        return text.encode(), 'text/plain; charset=utf-8'
    if fmt == 'csv':
        output = io.StringIO(newline='')
        writer = csv.writer(output)
        writer.writerow(['Action', 'Owner', 'Deadline', 'Completed', 'Timestamp', 'Evidence'])
        for item in data['actions']:
            writer.writerow([neutralize(item[k]) for k in ('text', 'owner', 'deadline', 'completed', 'timestamp', 'quote')])
        return ('\ufeff' + output.getvalue()).encode(), 'text/csv; charset=utf-8'
    lines = notes(data)
    if fmt == 'md':
        return ('# ' + '\n\n'.join(lines)).encode(), 'text/markdown; charset=utf-8'
    buffer = io.BytesIO()
    if fmt == 'docx':
        from docx import Document
        doc = Document()
        doc.add_heading(lines[0], 0)
        for line in lines[1:]:
            doc.add_paragraph(line)
        doc.save(buffer)
        return buffer.getvalue(), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    if fmt == 'pdf':
        from pathlib import Path
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.ttfonts import TTFont
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
        from reportlab.lib.styles import getSampleStyleSheet
        font = Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')
        styles = getSampleStyleSheet()
        if font.exists():
            pdfmetrics.registerFont(TTFont('DejaVu', str(font)))
            styles['BodyText'].fontName = 'DejaVu'
            styles['Title'].fontName = 'DejaVu'
        blocks = []
        for i, line in enumerate(lines):
            blocks.extend([Paragraph(escape(line), styles['Title'] if i == 0 else styles['BodyText']), Spacer(1, 6)])
        SimpleDocTemplate(buffer).build(blocks)
        return buffer.getvalue(), 'application/pdf'
    raise ValueError('Unsupported export format')
