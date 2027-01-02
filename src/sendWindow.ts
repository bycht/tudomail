// The timer is held by the desktop process, never by a composer component.
// Cancellation wins only until the timer hands off to the mail transport.
// Each message has its own timer, so a second reply never waits for the first.
export const undoDelay=5000
export const undoDelays=[undoDelay,10_000,30_000] as const
export function createSendWindow(commit?:(id:string)=>void){
  const pending=new Map<string,(ready:boolean)=>void>()
  function wait(id:string,delay=undoDelay){
    if(pending.has(id))return Promise.resolve(false)
    return new Promise<boolean>(resolve=>{
      const timer=setTimeout(()=>finish(true),delay)
      function finish(ready:boolean){
        if(pending.get(id)!==finish)return
        pending.delete(id)
        clearTimeout(timer)
        if(ready){
          try{commit?.(id)}catch{resolve(false);return}
        }
        resolve(ready)
      }
      pending.set(id,finish)
    })
  }
  function cancel(id?:string){
    const chosen=id===undefined?[...pending.values()]:[pending.get(id)].filter(f=>!!f)
    for(const finish of chosen)finish(false)
    return chosen.length>0
  }
  return {wait,cancel,waiting:()=>pending.size>0,count:()=>pending.size}
}
