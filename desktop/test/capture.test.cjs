const test = require('node:test');
const assert = require('node:assert/strict');
const {createCaptureHandler} = require('../capture.cjs');
function setup({response=1,supported=true}={}) {
 const contents={mainFrame:{url:'http://localhost:8080/'}};
 const sources=[{id:'screen:0:0',name:'Display'}];
 const prompts=[];
 const dialog={showMessageBox:async(_window,options)=>{prompts.push(options);return {response};}};
 const desktopCapturer={getSources:async()=>sources};
 const handler=createCaptureHandler({contents,window:{},origin:'http://localhost:8080',supportsAudio:supported,desktopCapturer,dialog});
 const request={frame:contents.mainFrame,securityOrigin:'http://localhost:8080',userGesture:true,audioRequested:true,preferredDisplaySurface:'monitor'};
 return {handler,request,contents,sources,prompts,dialog,desktopCapturer};
}
test('silent mode confirms capture, selects no meeting window, requests loopback with mute', async()=>{
 const {handler,request,prompts,sources}=setup();let result;
 await handler(request,x=>result=x);
 assert.equal(result.audio,'loopbackWithMute');assert.equal(result.video,sources[0]);
 assert.equal(prompts.length,1);assert.equal(prompts[0].title,'Start silent recording?');
});
test('denied consent, no audio source and unsupported platform fail closed', async()=>{
 for (const config of [{response:0},{supported:false}]) {
  const {handler,request}=setup(config);let result='untouched';await handler(request,x=>result=x);assert.equal(result,null);
 }
 const {handler,request,desktopCapturer}=setup();desktopCapturer.getSources=async()=>[];
 let result;await handler(request,x=>result=x);assert.equal(result,null);
});
test('cross-origin and frame requests cannot trigger capture or native confirmation',async()=>{
 const {handler,request,prompts}=setup();let result;
 await handler({...request,securityOrigin:'https://evil.example'},x=>result=x);
 assert.equal(result,null);assert.equal(prompts.length,0);
});
test('navigation while consent dialog is open cancels capture',async()=>{
 const {handler,request,contents,dialog}=setup();dialog.showMessageBox=async()=>{contents.mainFrame={url:'https://evil.example'};return {response:1};};
 let result;await handler(request,x=>result=x);assert.equal(result,null);
});
test('existing shared mode still uses explicit source selection and normal loopback',async()=>{
 const {handler,request,prompts}=setup();let result;
 await handler({...request,preferredDisplaySurface:'browser'},x=>result=x);
 assert.equal(result.audio,'loopback');assert.equal(prompts[0].title,'Choose a capture source');
});
test('source errors return rejection and do not leave the handler busy',async()=>{
 const {handler,request,desktopCapturer}=setup();desktopCapturer.getSources=async()=>{throw Error('permission denied');};
 const results=[];await handler(request,x=>results.push(x));await handler(request,x=>results.push(x));assert.deepEqual(results,[null,null]);
});
