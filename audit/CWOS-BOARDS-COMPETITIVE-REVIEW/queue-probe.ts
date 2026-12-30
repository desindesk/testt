import { BoardAutosaveQueue } from '../../packages/ui/src/boards/boardAutosave';
async function run() {
 const disk = new Map<string,string>();
 Object.defineProperty(globalThis,'localStorage',{value:{getItem:(k:string)=>disk.get(k),setItem:(k:string,v:string)=>disk.set(k,v),removeItem:(k:string)=>disk.delete(k)}});
 let release!:()=>void;
 const gate = new Promise<void>(resolve=>{release=resolve});
 const received: unknown[]=[];
 const executor={onUpdateItem:async (_b:string,_i:string,p:unknown)=>{received.push(p);await gate},onBatchUpdateItems:async()=>{},onDeleteItem:async()=>{},onUpdateBoardMeta:async()=>{}};
 const queue=new BoardAutosaveQueue('audit','fixture');
 for(const title of ['First edit','Final edit']) queue.enqueue({kind:'update_item',itemId:'card',patch:{payload:{title}}},executor);
 release(); await new Promise(resolve=>setTimeout(resolve,10));
 console.log(JSON.stringify({received,pending:queue.getPendingCount(),status:queue.getStatus()},null,2));
}
void run();
