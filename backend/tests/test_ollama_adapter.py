import json
import httpx
import pytest
from app.services import intelligence


def test_structured_ollama_protocol_and_every_batch(monkeypatch):
    requests=[]
    real_client=httpx.Client
    def handler(request):
        body=json.loads(request.content)
        assert body['stream'] is False
        assert body['format']['properties']['executive_summary']['minLength']==1
        data=json.loads(body['messages'][1]['content'])['transcript']
        requests.extend(s['id'] for s in data)
        result={'executive_summary':'Fixture summary','decisions':[{'text':'Fixture decision','quote':data[0]['text'],'segment_id':data[0]['id']}]}
        return httpx.Response(200,json={'message':{'content':json.dumps(result)}})
    monkeypatch.setattr(intelligence.httpx,'Client',lambda **kwargs:real_client(transport=httpx.MockTransport(handler),**kwargs))
    segments=[{'id':str(i),'start':i,'end':i+1,'text':'Test sentence. '*120,'speaker':'A'} for i in range(15)]
    summary=intelligence.summarize(segments,'test-model','General')
    assert requests==[s['id'] for s in segments]
    assert summary['batch_count']>1
    assert len(summary['decisions'])==summary['batch_count']


def test_empty_generated_summary_rejected(monkeypatch):
    real_client=httpx.Client
    monkeypatch.setattr(intelligence.httpx,'Client',lambda **kwargs:real_client(transport=httpx.MockTransport(lambda request:httpx.Response(200,json={'message':{'content':'{}'}})),**kwargs))
    with pytest.raises(ValueError):
        intelligence.summarize([{'id':'s','start':0,'text':'hello'}],'test-model','General')


def test_embedding_cardinality_rejected(monkeypatch):
    real_client=httpx.Client
    monkeypatch.setattr(intelligence.httpx,'Client',lambda **kwargs:real_client(transport=httpx.MockTransport(lambda request:httpx.Response(200,json={'embeddings':[[1,2]]})),**kwargs))
    with pytest.raises(ValueError,match='Invalid embedding'):
        intelligence.embed(['one','two'],'test-model')
