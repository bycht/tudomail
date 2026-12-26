// Isolated wire tests. Both services bind an ephemeral port on loopback only.
// Mail is retained in this process. No real provider or address is contacted.
import {createServer,type TLSSocket} from 'node:tls'
import {once} from 'node:events'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdtempSync,readFileSync,rmdirSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {imapOptions,smtpOptions} from '../desktop/mail/transport.ts'
import type {StoredAccount} from '../desktop/mail/settings.ts'

const gitOpenSSL='C:\\Program Files\\Git\\usr\\bin\\openssl.exe'
export const certTool=existsSync(gitOpenSSL)?gitOpenSSL:'openssl'
function certificate(){
  const folder=mkdtempSync(join(tmpdir(),'breeze-mail-test-'))
  const key=join(folder,'key.pem'),cert=join(folder,'cert.pem')
  try{
    execFileSync(certTool,['req','-x509','-newkey','rsa:2048','-sha256','-days','1','-nodes',
      '-subj','/CN=mail.breeze.test','-addext','subjectAltName=DNS:mail.breeze.test','-keyout',key,'-out',cert],{stdio:'pipe',windowsHide:true})
    return {key:readFileSync(key),cert:readFileSync(cert)}
  }finally{
    for(const path of [key,cert])if(existsSync(path))unlinkSync(path)
    rmdirSync(folder)
  }
}

export const userA='hello@studio.example', userB='design@river.example'
export const setupFor=(email:string)=>({email,name:'',password:'fixture-only',imapHost:'mail.breeze.test',
  smtpHost:'mail.breeze.test',imapPort:993 as const,smtpPort:465 as const,login:'',smtpLogin:''})
export const message=(uid:number,to=userA,subject='Design review',text='Can you join the design review on Friday?')=>[
  'From: Nina Park <nina@design.example>','To: '+to,'Subject: '+subject,'Message-ID: <m'+uid+'@design.example>',
  'Date: '+new Date(Date.now()-(60-uid)*60000).toUTCString(),'MIME-Version: 1.0','Content-Type: multipart/mixed; boundary="parts"','',
  '--parts','Content-Type: text/plain; charset=UTF-8','',text,
  '--parts','Content-Type: text/plain; name="notes.txt"','Content-Disposition: attachment; filename="notes.txt"','',
  'Sample notes','--parts--','',
].join('\r\n')
type Row={uid:number,source:string}
type Delivery={login:string,from:string,to:string,raw:string}
function readLines(socket:TLSSocket,consume:(line:string)=>void){
  let buffer=''
  socket.setEncoding('utf8')
  socket.on('error',()=>{})
  socket.on('data',chunk=>{
    buffer+=chunk
    let at
    while((at=buffer.indexOf('\r\n'))>=0){
      const line=buffer.slice(0,at)
      buffer=buffer.slice(at+2)
      consume(line)
    }
  })
}
function credentials(encoded:string){
  const values=Buffer.from(encoded,'base64').toString().split('\0')
  return values.at(-1)==='fixture-only'?values.at(-2):undefined
}
function inRange(value:number,range:string){
  return range.split(',').some(item=>{
    const [start,end]=item.split(':')
    return value>=+start&&value<=(!end?+start:end==='*'?Infinity:+end)
  })
}
export async function loopback(idle=false){
  const cert=certificate()
  const boxes=new Map<string,Row[]>([
    [userA,[{uid:3,source:message(3)},{uid:7,source:message(7,userA,'Travel itinerary','Booking confirmed for Thursday.')}]],
    [userB,[{uid:3,source:message(3,userB)},{uid:13,source:message(13,userB,'Website launch','Could you check the new home page?')}]],
  ])
  const deliveries:Delivery[]=[]
  const sentBoxes=new Map<string,Row[]>()
  const commands:string[]=[]
  const sockets=new Set<TLSSocket>()
  function track(s:TLSSocket){sockets.add(s);s.on('close',()=>sockets.delete(s))}
  const listeners=new Map<string,TLSSocket>()
  function push(to:string,row:Row){
    const rows=boxes.get(to)
    if(!rows)return
    rows.push(row)
    listeners.get(to)?.write('* '+rows.length+' EXISTS\r\n')
  }
  const imap=createServer(cert,s=>{
    track(s)
    let login='',pending='',watching='',sent=false
    s.on('close',()=>{if(listeners.get(login)===s)listeners.delete(login)})
    const send=(line:string)=>s.write(line+'\r\n')
    const caps='IMAP4rev1 AUTH=PLAIN SASL-IR'+(idle?' IDLE':'')
    send('* OK [CAPABILITY '+caps+'] Breeze test IMAP')
    readLines(s,line=>{
      if(line==='DONE'&&watching){
        send(watching+' OK completed')
        watching='';return
      }
      if(pending){line=pending+' AUTHENTICATE PLAIN '+line;pending=''}
      const [tag,cmd,...args]=line.split(' ')
      const ok=(text='Done')=>send(tag+' OK '+text)
      if(cmd==='AUTHENTICATE'||cmd==='LOGIN'){
        if(cmd==='AUTHENTICATE'&&!args[1]){pending=tag;send('+ ');return}
        const name=cmd==='LOGIN'?(args[1]?.replaceAll('"','')==='fixture-only'?args[0]?.replaceAll('"',''):''):credentials(args[1])
        if(!name||!boxes.has(name)){send(tag+' NO [AUTHENTICATIONFAILED] Invalid credentials');return}
        login=name;ok('[CAPABILITY '+caps+'] Authenticated');return
      }
      commands.push([cmd,...args].join(' '))
      if(cmd==='EXAMINE')sent=args.join(' ').replaceAll('"','')==='Outbox Archive'
      const messages=(sent?sentBoxes:boxes).get(login)||[]
      const next=(messages.at(-1)?.uid||0)+1
      switch(cmd){
        case 'CAPABILITY':send('* CAPABILITY '+caps);ok();return
        case 'LIST':
        case 'LSUB':
          if(args.join(' ')==='"" ""'){send('* LIST (\\Noselect) "/" ""');ok();return}
          send('* LIST (\\HasNoChildren) "/" "INBOX"')
          if(sentBoxes.has(login)&&!line.endsWith('"INBOX"'))send('* LIST (\\HasNoChildren \\Sent) "/" "Outbox Archive"')
          ok();return
        case 'IDLE':
          watching=tag;send('+ idling');return
        case 'EXAMINE':
          if(idle&&!sent)listeners.set(login,s)
          send('* FLAGS (\\Seen \\Flagged)')
          send('* '+messages.length+' EXISTS')
          send('* OK [UIDVALIDITY 89] UIDs valid')
          send('* OK [UIDNEXT '+next+'] Next')
          ok('[READ-ONLY] INBOX');return
        case 'FETCH':
        case 'UID':{
          const uid=cmd==='UID'
          const range=args[uid?1:0]
          for(const [i,row] of messages.entries()){
            if(!inRange(uid?row.uid:i+1,range))continue
            const size=Buffer.byteLength(row.source)
            const parts=['UID '+row.uid]
            if(line.includes('FLAGS'))parts.push('FLAGS ('+(row.uid===7?'\\Seen \\Flagged':'')+')')
            if(line.includes('RFC822.SIZE'))parts.push('RFC822.SIZE '+size)
            if(line.includes('INTERNALDATE'))parts.push('INTERNALDATE "23-Dec-2026 13:40:00 +0000"')
            if(line.includes('BODY.PEEK[]'))parts.push('BODY[] {'+size+'}\r\n'+row.source)
              if(/BODY\.PEEK\[HEADER\.FIELDS \(References In-Reply-To\)\]/i.test(line)){
                const headers=row.source.split('\r\n\r\n')[0].split('\r\n').filter(h=>/^(References|In-Reply-To):/i.test(h)).join('\r\n')+'\r\n\r\n'
                parts.push('BODY[HEADER.FIELDS (REFERENCES IN-REPLY-TO)] {'+Buffer.byteLength(headers)+'}\r\n'+headers)
              }
            send('* '+(i+1)+' FETCH ('+parts.join(' ')+')')
          }
          ok('Fetched');return
        }
        case 'LOGOUT':send('* BYE');ok();s.end();return
        case 'ID':send('* ID NIL');ok();return
        default:ok()
      }
    })
  })
  const smtp=createServer(cert,s=>{
    track(s)
    const send=(line:string)=>s.write(line+'\r\n')
    let login='',from='',targets:string[]=[],data:string[]|undefined
    send('220 mail.breeze.test ESMTP')
    readLines(s,line=>{
      if(data){
        if(line!=='.'){data.push(line.replace(/^\.\./,'.'));return}
        const raw=data.join('\r\n')+'\r\n'
        for(const to of targets){
          deliveries.push({login,from,to,raw})
          const rows=boxes.get(to)
          if(rows)push(to,{uid:(rows.at(-1)?.uid||0)+2,source:raw})
        }
        targets=[]
        data=undefined;send('250 2.0.0 Accepted');return
      }
      if(line.startsWith('EHLO'))send('250-mail.breeze.test\r\n250 AUTH PLAIN')
      else if(line.startsWith('AUTH PLAIN ')){
        const name=credentials(line.slice(11))
        login=name&&boxes.has(name)?name:''
        send(login?'235 2.7.0 Welcome':'535 5.7.8 Invalid credentials')
      }else if(line.startsWith('QUIT')){send('221 Bye');s.end()}
      else if(!login)send('530 Login required')
      else if(line.startsWith('MAIL FROM:')){from=line.match(/<(.+?)>/)?.[1]||'';send('250 OK')}
      else if(line.startsWith('RCPT TO:')){
        const to=line.match(/<(.+?)>/)?.[1]||''
        if(!to.startsWith('reject@'))targets.push(to)
        send(to.startsWith('reject@')?'550 5.1.1 No such recipient':'250 OK')
      }else if(line==='DATA'){data=[];send('354 Start writing')}
      else send('250 OK')
    })
  })
  function listen(server:typeof imap){
    const ready=once(server,'listening')
    server.listen(0,'127.0.0.1')
    return ready
  }
  await Promise.all([listen(imap),listen(smtp)])
  const port=(s:typeof imap)=>(s.address() as {port:number}).port
  const settings=localSettings(port(imap),port(smtp),cert.cert)
  return {boxes,sentBoxes,commands,deliveries,settings,push,listeners,imap:port(imap),smtp:port(smtp),ca:cert.cert,close(){
    for(const s of sockets)s.destroy()
    smtp.close();imap.close()
  }}
}
export function localSettings(imap:number,smtp:number,ca:Buffer){
  return {
    imapOptions:(a:StoredAccount)=>{
      const o=imapOptions(a)
      return {...o,host:'127.0.0.1',servername:'mail.breeze.test',port:imap,tls:{...o.tls,servername:'mail.breeze.test',ca}}
    },
    smtpOptions:(a:StoredAccount)=>{
      const o=smtpOptions(a)
      return {...o,host:'127.0.0.1',port:smtp as 465,tls:{...o.tls,servername:'mail.breeze.test',ca}}
    }
  }
}
