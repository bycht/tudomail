// The timer is held by the desktop process, never by a composer component.
// Cancellation wins only until the timer hands off to the mail transport.
export const undoDelay=5000
export function createSendWindow(commit?:(id:string)=>void){
  let pending:{id:string,finish:(ready:boolean)=>void}|undefined
  function wait(id:string){
    if(pending)return Promise.resolve(false)
    return new Promise<boolean>(resolve=>{
      const timer=setTimeout(()=>finish(true),undoDelay)
      function finish(ready:boolean){
        if(pending?.finish!==finish)return
        pending=undefined
        clearTimeout(timer)
        if(ready){
          try{commit?.(id)}catch{resolve(false);return}
        }
        resolve(ready)
      }
      pending={id,finish}
    })
  }
  function cancel(id?:string){
    if(!pending||id!==undefined&&id!==pending.id)return false
    pending.finish(false)
    return true
  }
  return {wait,cancel,waiting:()=>!!pending}
}
