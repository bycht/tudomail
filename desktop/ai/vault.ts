import {protectedStore} from '../protected.ts'
import type {Persistence} from './service.ts'

export function vault():Persistence{
  return protectedStore('assistant.bin',value=>{
    const data=value as Awaited<ReturnType<Persistence['read']>>
    if(typeof data?.host!=='string'||!data.host.startsWith('urn:uuid:'))throw new Error('Invalid registration')
    return data
  })
}
