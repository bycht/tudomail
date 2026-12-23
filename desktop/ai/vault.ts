import { app,safeStorage } from 'electron'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Persistence } from './service.ts'

export function vault():Persistence{
  const path=join(app.getPath('userData'),'assistant.bin')
  async function ready(){
    if(!await safeStorage.isAsyncEncryptionAvailable()||
      (process.platform==='linux'&&safeStorage.getSelectedStorageBackend()==='basic_text'))
      throw new Error('Protected storage unavailable')
  }
  const write:Persistence['write']=async(value,signal)=>{
    await ready()
    const bytes=await safeStorage.encryptStringAsync(JSON.stringify(value))
    signal?.throwIfAborted()
    writeFileSync(path+'.tmp',bytes,{mode:0o600,flush:true})
    renameSync(path+'.tmp',path)
  }
  return {
    async read(){
      await ready()
      if(!existsSync(path))return
      const {result,shouldReEncrypt}=await safeStorage.decryptStringAsync(readFileSync(path))
      const data=JSON.parse(result)
      if(typeof data?.host!=='string'||!data.host.startsWith('urn:uuid:'))throw new Error('Invalid registration')
      if(shouldReEncrypt)await write(data)
      return data
    },
    write,
  }
}
