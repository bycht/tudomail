// Share one reading request across mounted rows and promote it when opened.
// Interactive draft translation has its own channel.
export type Priority='history'|'background'|'list'|'chat'|'task'|'reader'|'single'|'replySource'
const weight:Record<Priority,number>={background:-2,history:-1,list:0,chat:1,task:2,reader:3,single:3,replySource:4}
export function createTranslationQueue(){
  type Job={key?:string,priority:Priority,run:()=>Promise<void>,resolve:()=>void,reject:(e:unknown)=>void,
    promise:Promise<void>,watchers:Set<AbortSignal>,started:boolean}
  const jobs=new Map<string,Job>()
  const pending=new Set<Job>()
  let running=false
  async function drain(){
    if(running)return
    running=true
    try{
      while(pending.size){
        const [job]=[...pending].sort((a,b)=>weight[b.priority]-weight[a.priority])
        pending.delete(job)
        try{
          if(!job.watchers.size)throw Error('cancelled')
          job.started=true
          await job.run()
          job.resolve()
        }catch(error){job.reject(error)}
        finally{if(job.key&&jobs.get(job.key)===job)jobs.delete(job.key)}
      }
    }finally{running=false}
  }
  return (key:string|undefined,priority:Priority,signal:AbortSignal,run:()=>Promise<void>)=>{
    if(signal.aborted)return Promise.reject(Error('cancelled'))
    let job=key?jobs.get(key):undefined
    if(!job){
      let resolve!:()=>void,reject!:(e:unknown)=>void
      const promise=new Promise<void>((ok,fail)=>{resolve=ok;reject=fail})
      job={promise,resolve,reject,key,priority,run,watchers:new Set(),started:false}
      if(key)jobs.set(key,job)
      pending.add(job)
      queueMicrotask(()=>void drain())
    }else if(weight[priority]>weight[job.priority])job.priority=priority
    const current=job
    const abort=()=>{
      current.watchers.delete(signal)
      if(current.watchers.size||current.started)return
      pending.delete(current)
      if(key)jobs.delete(key)
      current.reject(Error('cancelled'))
    }
    current.watchers.add(signal)
    signal.addEventListener('abort',abort,{once:true})
    return current.promise.finally(()=>signal.removeEventListener('abort',abort))
  }
}
