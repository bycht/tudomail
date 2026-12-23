import { app,safeStorage } from 'electron'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export function protectedStore<T>(file:'assistant.bin'|'mailboxes.bin',validate:(value:unknown)=>T){
  const path=join(app.getPath('userData'),file)
  async function ready(){
    if(!await safeStorage.isAsyncEncryptionAvailable()||
      (process.platform==='linux'&&safeStorage.getSelectedStorageBackend()==='basic_text'))
      throw new Error('Protected storage unavailable')
  }
  const write=async(value:T,signal?:AbortSignal)=>{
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
      const data=validate(JSON.parse(result))
      if(shouldReEncrypt)await write(data)
      return data
    },
    write,
  }
}
