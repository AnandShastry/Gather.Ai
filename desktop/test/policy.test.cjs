const test = require('node:test');
const assert = require('node:assert/strict');
const {serverURL, sameOrigin, supportedSystemAudio, allowedMedia, allowedCapture} = require('../policy.cjs');

test('trusted server origin rejects credentials, insecure remote HTTP, paths and queries', () => {
  assert.equal(serverURL(), 'http://localhost:8080');
  assert.equal(serverURL('https://vakyasmriti.example'), 'https://vakyasmriti.example');
  for (const url of ['http://remote.example','https://user:secret@site.example','file:///tmp/app','http://localhost:8080?token=x','http://localhost:8080/path']) assert.throws(()=>serverURL(url));
  assert.equal(sameOrigin('http://localhost:8080.evil.example', 'http://localhost:8080'), false);
});
test('native mode is gated to Windows and macOS 14.2+', () => {
  assert.equal(supportedSystemAudio('darwin','23.1.0'),false);
  assert.equal(supportedSystemAudio('darwin','23.2.0'),true);
  assert.equal(supportedSystemAudio('darwin','25.0.0'),true);
  assert.equal(supportedSystemAudio('win32','10.0'),true);
  assert.equal(supportedSystemAudio('linux','6.0'),false);
});
test('camera and unrelated permissions are denied; mic and display permission are separated', () => {
  assert.equal(allowedMedia('media',{mediaTypes:['audio']}),true);
  assert.equal(allowedMedia('media',{mediaTypes:['audio','video']}),false);
  assert.equal(allowedMedia('media',{mediaType:'video'}),false);
  assert.equal(allowedMedia('media',{}),false);
  assert.equal(allowedMedia('geolocation',{}),false);
  assert.equal(allowedMedia('display-capture',{}),true);
});
test('capture requires top frame, trusted origin, audio request and user gesture', () => {
  const frame={url:'http://localhost:8080/'};
  const request={frame,securityOrigin:'http://localhost:8080',userGesture:true,audioRequested:true};
  assert.equal(allowedCapture(request,frame,'http://localhost:8080'),true);
  for (const changed of [{frame:{url:frame.url}},{frame:null},{securityOrigin:'https://attacker.example'},{userGesture:false},{audioRequested:false}]) {
    assert.equal(allowedCapture({...request,...changed},frame,'http://localhost:8080'),false);
  }
});
