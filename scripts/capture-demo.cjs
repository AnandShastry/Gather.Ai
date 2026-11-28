const {chromium}=require('playwright');
const path=require('node:path');
(async()=>{
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});
const meeting={id:'demo',title:'Product planning · Demo meeting',created_at:'2026-11-20T10:00:00Z',status:'ready',progress:100,error:null,duration:720,language:'en',summary_stale:false};
const segments=[{id:'s1',start:0,end:15,speaker:'SPEAKER_00',text:'We agreed to launch the pilot next month with the support team.'},{id:'s2',start:15,end:32,speaker:'SPEAKER_01',text:'I will prepare the onboarding checklist by Friday.'}];
const detail={...meeting,segments,speakers:{SPEAKER_00:'Speaker A',SPEAKER_01:'Speaker B'},actions:[{id:'a1',text:'Prepare the onboarding checklist',owner:'Speaker B',deadline:'Friday',completed:false,segment_id:'s2',quote:segments[1].text,timestamp:15}],summary:{executive_summary:'The team agreed to launch a support pilot next month. The onboarding checklist is due Friday, with weekly feedback reviews during the pilot.',decisions:[{text:'Launch the support pilot next month',segment_id:'s1',quote:segments[0].text,timestamp:0}],topics:['Pilot rollout','Onboarding','Customer feedback']},analytics:{speech_seconds:600,silence_seconds:120,speakers:[{speaker:'SPEAKER_00',seconds:360,percentage:60},{speaker:'SPEAKER_01',seconds:240,percentage:40}],method:'Demo data'}};
await page.route('**/api/**',r=>{const u=new URL(r.request().url()).pathname;if(u.endsWith('/media'))return r.fulfill({path:path.resolve('fixtures/jfk.wav'),contentType:'audio/wav'});let data=u==='/api/auth/me'?{id:'demo-user',email:'demo@example.test',role:'admin'}:u==='/api/meetings'?[meeting]:u==='/api/meetings/demo'?detail:u==='/api/templates'?[{id:'general',name:'General meeting',prompt:''}]:[];return r.fulfill({json:data});});
await page.addInitScript(()=>{localStorage.setItem('theme','light');window.vakyasmritiDesktop={systemAudio:true,platform:'darwin',captureState(){}};});
const dir=path.resolve('docs/screenshots');require('node:fs').mkdirSync(dir,{recursive:true});
await page.goto('http://localhost:4179');await page.getByText('Developed by Anand Shastry').waitFor();
await page.screenshot({path:path.join(dir,'dashboard.png'),fullPage:true});
await page.getByRole('button',{name:'Record meeting',exact:true}).click();await page.getByRole('heading',{name:'Record a meeting',exact:true}).waitFor();await page.screenshot({path:path.join(dir,'recorder.png'),fullPage:true});
await page.getByRole('button',{name:/^Meetings/}).click();await page.getByText(meeting.title,{exact:true}).first().click();await page.getByText(detail.summary.executive_summary,{exact:true}).waitFor();await page.waitForFunction(()=>document.querySelector('video')?.readyState>=1);await page.screenshot({path:path.join(dir,'meeting-summary.png'),fullPage:true});
await page.getByRole('button',{name:/^transcript$/i}).click();await page.getByText(segments[0].text,{exact:true}).waitFor();await page.screenshot({path:path.join(dir,'transcript.png'),fullPage:true});
await browser.close();console.log('Four demo-only screenshots captured');
})().catch(e=>{console.error(e);process.exit(1)});
