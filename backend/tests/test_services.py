import json
from pathlib import Path
import pytest
from app.schemas import Intelligence
from app.services.intelligence import validate_evidence
from app.services.analytics import analytics, union_duration
from app.services.exports import export_meeting, stamp, neutralize
from app.security import password_hash, verify_password

@pytest.fixture
def segments():
    return json.loads((Path(__file__).parents[2]/'fixtures/transcript.json').read_text())

def test_citation_validation_and_no_invented_owner(segments):
    result=validate_evidence(Intelligence(executive_summary='Test fixture', actions=[{'text':'Send requirements','segment_id':'seg-2','quote':segments[1]['text'],'owner':'Priya','deadline':'Friday'}, {'text':'Unknown','segment_id':'seg-2','quote':segments[1]['text'],'owner':'Rahul','deadline':'Monday'}],decisions=[{'text':'Invented','segment_id':'missing','quote':'Never said'}, {'text':'False quote','segment_id':'seg-1','quote':'not in source'}]),segments)
    assert result['actions'][0]['timestamp']==6
    assert result['actions'][0]['owner']=='Priya'
    assert result['actions'][1]['owner']=='unspecified'
    assert result['actions'][1]['deadline']=='unspecified'
    assert result['decisions']==[] and result['rejected_evidence_count']==2

def test_union_analytics(segments):
    assert union_duration([(1,5),(3,7),(10,12)])==8
    report=analytics(segments,30)
    assert report['speech_seconds']==21
    assert report['silence_seconds']==9
    assert sum(s['percentage'] for s in report['speakers'])==100

def test_passwords_and_csv_injection():
    stored=password_hash('test-password')
    assert stored!=password_hash('test-password')
    assert verify_password('test-password',stored)
    assert not verify_password('wrong',stored)
    for attack in ('=CMD()', '+SUM(1)', '@evil', '  =evil', '\tvalue'):
        assert neutralize(attack).startswith("'")

def test_subtitles_unicode_and_timestamps(segments):
    data={'segments':segments,'speakers':{},'title':'Test','summary':{},'actions':[]}
    srt,_=export_meeting(data,'srt')
    assert '00:00:06,000 --> 00:00:12,000' in srt.decode()
    assert segments[-1]['text'] in srt.decode()
    vtt,_=export_meeting(data,'vtt')
    assert vtt.startswith(b'WEBVTT\n')
    assert stamp(3599.9999)=='01:00:00.000'
