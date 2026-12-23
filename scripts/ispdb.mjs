// Run with Node 24 against a local checkout of thunderbird/autoconfig.
// Only public IMAP/SMTP connection parameters from the specified revision are shipped.
import {readdir,readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {parseConfig} from '../desktop/mail/config.ts'

const [root,revision]=process.argv.slice(2)
if(!root||!/^[a-f0-9]{40}$/.test(revision))throw Error('Provide an ISPDB checkout and its full commit hash')
const path=join(root,'ispdb')
const providers=[]
const seen=new Set()
for(const file of (await readdir(path)).sort()){
  if(!file.endsWith('.xml'))continue
  const configs=parseConfig(await readFile(join(path,file),'utf8'))
  for(const {domains,hint} of configs){
    const names=domains.filter(domain=>!seen.has(domain))
    if(!names.length)continue
    providers.push({domains:names,...hint})
    for(const domain of names)seen.add(domain)
  }
}
if(!providers.length)throw Error('No supported providers')
const source='https://github.com/thunderbird/autoconfig/tree/'+revision
const notice='Derived from Thunderbird ISPDB, created by Ben Bucksch. Mozilla Public License 2.0.\n'+source+'\n\n'
await writeFile('desktop/mail/ispdb.json',JSON.stringify({source,providers},null,2)+'\n')
await writeFile('desktop/mail/ISPDB-LICENSE.txt',notice+(await readFile(join(root,'LICENSE'),'utf8')).trimEnd()+'\n')
console.log(providers.length+' provider configurations for '+seen.size+' domains')
