export type AvatarRequest={requestId:string,description:string,agent:string}
export type AvatarFailure='signed-out'|'usage-limit'|'no-image'|'timed-out'|'failed'|'canceled'|'unavailable'
export type AvatarResult={ok:true,dataUrl:string}|{ok:false,error:AvatarFailure}

export interface AvatarApi{
  agents():Promise<string[]>
  generate(input:AvatarRequest):Promise<AvatarResult>
  cancel(requestId:string):Promise<void>
}
