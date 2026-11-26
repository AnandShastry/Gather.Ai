"""Exercise a real deployed pipeline; requires httpx and a consented recording."""
import argparse
import getpass
import time
from pathlib import Path
import httpx

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--url',default='http://localhost:8080')
parser.add_argument('--email',default='admin@localhost')
parser.add_argument('--recording',type=Path,required=True)
parser.add_argument('--consent',action='store_true',help='Attest required recording consent')
parser.add_argument('--timeout',type=int,default=3600)
parser.add_argument('--delete-after',action='store_true')
args=parser.parse_args()
if not args.consent:
    parser.error('--consent is required')
password=getpass.getpass('Password: ')
with httpx.Client(base_url=args.url,timeout=120) as client:
    response=client.post('/api/auth/login',json={'email':args.email,'password':password});response.raise_for_status()
    with args.recording.open('rb') as recording:
        response=client.post('/api/meetings',data={'title':'Pipeline acceptance check','consent':'true'},files={'file':(args.recording.name,recording)})
    response.raise_for_status();mid=response.json()['id']
    print('Created',mid)
    try:
        deadline=time.monotonic()+args.timeout
        while time.monotonic()<deadline:
            response=client.get('/api/meetings/'+mid);response.raise_for_status();meeting=response.json()
            print(meeting['status'],meeting['progress'])
            if meeting['status']=='failed':
                raise RuntimeError(meeting['error'])
            if meeting['status']=='ready':
                break
            time.sleep(5)
        else:
            raise TimeoutError('Pipeline did not finish within the timeout')
        assert meeting['segments'], 'No transcript'
        assert meeting['summary'].get('executive_summary'), 'No summary'
        lookup={s['id']:s for s in meeting['segments']}
        for item in meeting['actions']+meeting['summary'].get('decisions',[]):
            assert item['segment_id'] in lookup
            assert item['quote'] in lookup[item['segment_id']]['text']
        for fmt in ('pdf','docx','csv','txt','srt','vtt','json','md'):
            response=client.get(f'/api/meetings/{mid}/export/{fmt}');response.raise_for_status();assert response.content
        print('PASS: actual upload, worker completion, transcript, summary, evidence references and eight exports. Review text/attribution accuracy manually.')
    finally:
        if args.delete_after:
            client.delete('/api/meetings/'+mid).raise_for_status()
