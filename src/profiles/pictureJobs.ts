// Adapted from stablyai/orca @ 74da4904af1e04cdeaad44a70a9176225fd363ba
// Copyright (c) 2026 Lovecast Inc. MIT, see ../orca/LICENSE.txt.
// avatar-generation-requests.ts, adapted to the mail profile owner and desktop bridge.
// A job stays with its profile while the picker is closed. Results are never auto-applied.
import type {AvatarApi,AvatarFailure} from '../avatarApi.ts'
import {imageBlob,squareImage} from './avatarImage.ts'

export type Photo={kind:'image',src:string,description?:string}
type Pending={requestId:string,description:string,preview?:Photo,error?:AvatarFailure}
export class PictureJobs{
  private jobs=new Map<string,Pending>()
  private listeners=new Set<()=>void>()
  subscribe=(listener:()=>void)=>{this.listeners.add(listener);return ()=>{this.listeners.delete(listener)}}
  get=(key:string)=>this.jobs.get(key)
  private update(key:string,state?:Pending){
    if(state)this.jobs.set(key,state)
    else this.jobs.delete(key)
    for(const changed of this.listeners)changed()
  }
  discard(key:string){
    if(!this.get(key)?.requestId)this.update(key)
  }
  // The picture picker only changes the surrounding form's draft. A cancelled
  // edit must leave the generated preview available when reopened.
  saved(photo:Photo){
    for(const [key,job] of this.jobs){
      if(job.preview===photo)this.discard(key)
    }
  }
  cancel(api:AvatarApi,key:string){
    const job=this.get(key)
    if(!job?.requestId)return
    this.update(key,job.preview?{...job,requestId:''}:undefined)
    void api.cancel(job.requestId).catch(()=>{})
  }
  async run(api:AvatarApi,key:string,description:string,agent:string,
    notify:(ok:boolean)=>void,resize=async (data:string)=>squareImage(imageBlob(data))){
    const previous=this.get(key)
    if(previous?.requestId||!description.trim()||description.length>500)return
    const requestId=crypto.randomUUID()
    const pending={requestId,description,preview:previous?.preview}
    this.update(key,pending)
    const current=()=>this.get(key)===pending
    let result:Pending
    try{
      const outcome=await api.generate({requestId,description,agent})
      if(!current())return
      if(outcome.ok){
        const src=await resize(outcome.dataUrl)
        result={description,requestId:'',preview:{kind:'image',src,description}}
      }else result={...pending,requestId:'',error:outcome.error}
    }catch{result={...pending,requestId:'',error:'failed'}}
    if(!current())return
    this.update(key,result)
    if(result.error!=='canceled')notify(!result.error)
  }
}

export const pictureJobs=new PictureJobs()

// Local hints only. Never insert a real name, address or mail content into an agent request.
const ideas=[
  [/开发|技术|コード|開発|github|vercel|dev\b|code|programming/i,'An otter in blue headphones holding a silver laptop on a pale blue background'],
  [/银行|銀行|账单|請求|財務|支付|billing|bank|payment|invoice/i,'A honey-colored bear hugging a mint coin purse on a cream background'],
  [/求职|招聘|就活|採用|job|career|interview/i,'A penguin in a coral bow tie holding a blue portfolio on a mint background'],
  [/出行|航班|旅行|旅程|travel|flight|trip/i,'A white seagull in a blue pilot cap holding a paper plane on a sky-blue background'],
  [/智能|人工知能|\bai\b|openai|claude|chatgpt|gemini/i,'A pearl-white robot with a tiny star antenna holding a violet envelope on a lilac background'],
  [/邮差|邮局|快递|郵便|配達|postman|courier|delivery/i,'A little fox in a blue postal cap carrying a white envelope on a peach background'],
] as const

export function ideaFor(label:string){
  return ideas.find(([category])=>category.test(label))?.[1]??ideas[Math.floor(Math.random()*ideas.length)][1]
}
