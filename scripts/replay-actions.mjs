// Read only the embedded snapshot. Do not open the page or run its scripts.
// Previous UI programs run inside the app's restricted QuickJS interpreter.
// No model calls, message text in logs or changes to the original capture.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {checkCard} from '../src/prepared.ts'
import {createEngine,renderProgram} from '../src/live/engine.ts'
import {inspectView} from '../src/live/session.ts'

const file=process.argv[2]
if(!file)throw Error('Pass a local Tudo Mail capture as the first argument.')
const content=readFileSync(file,'utf8')
const record=content.match(/<script id="snapshot" type="text\/plain">([a-z0-9+/=\s]+)<\/script>/i)
if(!record)throw Error('Missing capture data')
const snapshot=JSON.parse(Buffer.from(record[1],'base64').toString())
const engine=await createEngine()
const digest=value=>createHash('sha256').update(value).digest('hex')
const run=async req=>renderProgram(engine,req)
const output=[]
for(const group of snapshot.groups){
  const rows=snapshot.rows.filter(r=>r.gid===group.gid)
  const data={group:group.gid,total:rows.length,independent:group.separate,initial:{},suppliedUI:0,
    integrityChecks:0,runnable:[],maskedReturns:[],unavailable:[],current:{},backgroundPrograms:0}
  const count=(map,key)=>{map[key]=(map[key]||0)+1}
  for(const row of rows){
    if(!Number.isInteger(row.no))throw Error('Malformed row')
    count(data.initial,row.kind)
    if(row.askedUI)data.suppliedUI++
    if(row.rawMasked)data.maskedReturns.push(row.no)
    if(row.kind==='live'){
      const live=row.card.live
      if(digest(live.source)!==row.proof)throw Error('Saved UI integrity mismatch')
      data.integrityChecks++
      if(await inspectView(live,run,()=>false))data.runnable.push(row.no)
    }
    if(!group.separate)continue
    if(!row.raw||!row.source){data.unavailable.push(row.no);continue}
    // No replacements, new instructions, decoding of obscured data, or repairs.
    let raw
    try{raw=JSON.parse(row.raw)}catch{data.unavailable.push(row.no);continue}
    const response=checkCard(raw,{subject:row.subject,text:row.source,lang:'zh-CN'})
    if(response.live)data.backgroundPrograms++
    const kind=response.error||response.card?.action||'none'
    ;(data.current[kind]??=[]).push(row.no)
  }
  if(data.backgroundPrograms)throw Error('A background result contained a program')
  output.push(data)
}
console.log(JSON.stringify(output,null,2))
