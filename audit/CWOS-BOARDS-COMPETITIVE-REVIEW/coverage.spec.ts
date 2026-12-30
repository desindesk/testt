import {test,expect} from '@playwright/test';
import {startOwner,post} from '../../tests/e2e/adaptive-ui-helpers';
import fs from 'node:fs';
import path from 'node:path';
test('render isolated studio cards and reload persisted text',async({page,request})=>{
 await startOwner(page,request,'board.gallery@fixture.test','Ava Chen','Design review');
 const kinds=['note','sticky_note','text','todo_list','column','nested_board','image','file_ref','folder_ref','link','swatch','table','drawing','shape','document','video','audio','map','divider','comment_pin','board_shortcut'];
 const root=path.join(__dirname,'screenshots/current');
 const results:unknown[]=[];
 for(const kind of kinds){
  try {
   const {board}=await post<{board:{id:string}}>(page,'/v1/boards',{name:'Material study · '+kind});
   const card=await post(page,'/v1/visual-boards/'+board.id+'/items',{kind,x:80,y:80,width:340,payload:{title:'Courtyard study',label:'Courtyard',name:'Limestone',text:'Study the western light',content:'Review the finishes at the next pin-up.',hex:'#cfbc9e'}});
   await page.goto('/my-work/boards/'+board.id);
   const item=page.locator('[data-item-kind="'+kind+'"]').first();
   await item.waitFor({timeout:4000});
   await item.screenshot({path:path.join(root,kind+'.png')});
   results.push([kind,'rendered']);
  } catch(e){results.push([kind,String(e).slice(0,180)])}
  fs.writeFileSync(path.join(__dirname,'element-results.json'),JSON.stringify(results,null,2));
 }
});
test('real renderer with controlled mixed workspace responses',async({page,request})=>{
 await startOwner(page,request,'board.perf@fixture.test','Ravi Chen','Performance studio');
 const {board}=await post<{board:{id:string}}>(page,'/v1/boards',{name:'Facade finishes'});
 await post(page,'/v1/visual-boards/'+board.id+'/items',{kind:'note',x:70,y:70,width:240,payload:{title:'Original',content:'Before'}});
 const url='/v1/visual-boards/'+board.id+'/workspace';
 const route='/my-work/boards/'+board.id;
 await page.goto(route);
 const title=page.getByLabel('Note title',{exact:true});
 const body=page.getByLabel('Note body',{exact:true});
 await title.fill('Changed title');await body.fill('Changed body');
 await page.waitForTimeout(1100); await page.reload();
 const recovery={title:await title.inputValue(),body:await body.inputValue()};
 fs.writeFileSync(path.join(__dirname,'reloaded-note.json'),JSON.stringify(recovery));
 await page.screenshot({path:path.join(__dirname,'screenshots/defects/rapid-edit-reload.png')});
 const ws=await (await page.request.get(url)).json();
 const rows=[];
 for(const n of [50,100,500,1000,5000]){
  const kinds=['note','image','file_ref','swatch','text','column','link'];
  const data={...ws,items:Array.from({length:n},(_,i)=>({...ws.items[0],id:'fixture-'+i,kind:kinds[i%7],x:(i%50)*270+40,y:Math.floor(i/50)*180+40,height:140,groupId:i%4===0?'group-'+Math.floor(i/8):null,payload:{title:'Finish '+i,text:'Limestone',fileName:'Plan.pdf',src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aDo0AAAAASUVORK5CYII=',caption:'Sample '+i}}))};
  await page.route('**'+url,r=>r.fulfill({json:data}));
  const start=Date.now();await page.reload();const card=page.locator('[data-item-kind]').first();await card.waitFor({timeout:10000});
  const loadMs=Date.now()-start;
  let selectionMs:number|null=null;try{const t=Date.now();await card.click({position:{x:3,y:3},timeout:1500});await page.getByTestId('visual-board-context-toolbar').waitFor({timeout:1500});selectionMs=Date.now()-t;}catch{}
  await page.mouse.move(740,480);
  const frames=page.evaluate(()=>new Promise<number[]>(resolve=>{const a:number[]=[];let last=performance.now();const sample=(v:number)=>{a.push(v-last);last=v;if(a.length<45)requestAnimationFrame(sample);else resolve(a.slice(1));};requestAnimationFrame(sample);}));
  for(let k=0;k<14;k++)await page.mouse.wheel(14,12);
  const dt=await frames;
  rows.push({n,loadMs,selectionMs,domCards:await page.locator('[data-item-kind]').count(),frameIntervalP95:dt.sort((a,b)=>a-b)[Math.floor(.95*dt.length)],heapBytes:await page.evaluate(()=>(performance as any).memory?.usedJSHeapSize)});
  fs.writeFileSync(path.join(__dirname,'browser-benchmark.json'),JSON.stringify(rows,null,2));await page.unroute('**'+url);await page.evaluate(()=>{for(const k of Object.keys(localStorage))if(k.includes('viewport')) localStorage.removeItem(k)});
 }
});

