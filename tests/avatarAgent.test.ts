import test,{type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {access,link,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createAvatarService} from '../desktop/avatars/service.ts'
import {avatarGenerationPrompt} from '../desktop/avatars/command.ts'
import {avatarRunFailure,codexThreadId,grokImagePaths} from '../desktop/avatars/output.ts'
import {trackOutput} from '../desktop/avatars/image.ts'
import type {Installed,Launch} from '../desktop/avatars/launch.ts'

const pixel='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZfoAAAAASUVORK5CYII='
const ok={ok:true,dataUrl:'data:image/png;base64,'+pixel}
const request={agent:'codex',description:'小海獭 & "$(foo)"\n红围巾',requestId:'job-1'}
const event=(thread_id:string)=>JSON.stringify({type:'thread.started',thread_id})
const generated=(path:string)=>[
  {type:'tool_call',toolName:'image_gen',toolCallId:'id'},
  {type:'tool_call_update',toolCallId:'id',status:'completed',
    content:[{content:{type:'text',text:JSON.stringify({path})}}]}
].map(line=>JSON.stringify(line)).join('\n')
const exit=(stdout='',code=0)=>({stdout,stderr:'',code})
async function homeDir(t:TestContext){
  const home=await mkdtemp(join(await realpath(tmpdir()),'tudo-avatar-test-'))
  t.after(async()=>rm(home,{recursive:true,force:true}))
  return home
}
function fake(home:string,handle:Launch,timeout?:number){
  return createAvatarService(async agent=>({agent,binary:'fake',env:{XAI_API_KEY:'fake'},home}),async(...args)=>{
    const [,command]=args
    if(command[0]==='features')return exit('image_generation   stable   true\n')
    if(command[0]==='login'||command[0]==='--version')return exit()
    return handle(...args)
  },timeout)
}

test('Avatar prompt keeps the visual brief and uses the mail icon treatment only for unspecified details',()=>{
  const description='一只侧身的水獭，水彩画风'
  const prompt=avatarGenerationPrompt(description)
  assert.ok(prompt.includes(description))
  assert.match(prompt,/only for unspecified details/)
  assert.match(prompt,/circular crop/)
  assert.match(prompt,/vertical oval eyes in deep navy \(#163C83\)/)
  assert.match(prompt,/curved smile/)
  assert.match(prompt,/rounded joins/)
  assert.match(prompt,/highlight.*narrow band/)
})

test('Codex uses a separate, read-only run and only the explicit description. A temporary image is cleaned up',async t=>{
  const home=await homeDir(t)
  const thread=randomUUID()
  const dir=join(home,'generated_images',thread)
  let run:Parameters<Launch>|undefined
  const api=fake(home,async(...args)=>{
    run=args
    await mkdir(dir,{recursive:true})
    await writeFile(join(dir,'paint.png'),Buffer.from(pixel,'base64'))
    return exit(event(thread))
  })
  assert.deepEqual(await api.agents(),['codex','grok'])
  assert.deepEqual(await api.generate({...request,body:'private mail',address:'private@example.org'}),ok)
  assert.ok(run)
  const [,args,cwd,,prompt]=run
  assert.equal(args[0],'exec')
  assert.ok(args.includes('--ephemeral')&&args.includes('read-only')&&args.includes('--ignore-user-config'))
  assert.ok(args.includes('features.shell_tool=false')&&args.includes('features.plugins=false'))
  assert.ok(args.includes(cwd))
  assert.doesNotMatch(args.join(' '),/海獭|private/)
  assert.match(prompt!,/小海獭/)
  assert.doesNotMatch(prompt!,/\n|private/)
  await assert.rejects(access(cwd))
  await assert.rejects(access(dir))
})

test('Grok reads a private prompt file and accepts only completed image_gen tool paths under its own sessions directory',async t=>{
  const home=await homeDir(t)
  let file='',root='',input:string|undefined,prompt='',args:string[]=[]
  const api=fake(home,async(_tool,argv,cwd,_signal,stdin)=>{
    input=stdin
    args=argv
    file=argv[argv.indexOf('--prompt-file')+1]
    prompt=await readFile(file,'utf8')
    root=join(home,'sessions',encodeURIComponent(cwd).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase()))
    const path=join(root,'images','saved.png')
    await mkdir(join(root,'images'),{recursive:true})
    await writeFile(path,Buffer.from(pixel,'base64'))
    return exit(generated(path))
  })
  assert.deepEqual(await api.generate({...request,agent:'grok'}),ok)
  assert.equal(input,undefined)
  assert.match(prompt,/小海獭/)
  assert.ok(args.includes('dontAsk')&&args.includes('image_gen')&&args.includes('--no-memory'))
  await assert.rejects(access(file))
  await assert.rejects(access(root))
  assert.deepEqual(grokImagePaths(generated('image.png').replace('image_gen','text')),[])
  assert.deepEqual(grokImagePaths(generated('image.png').replace('completed','pending')),[])
})

test('Only new private regular rasters are returned. Never rediscover or remove an existing session',async t=>{
  const home=await homeDir(t)
  const thread=randomUUID(),base=join(home,'generated_images')
  const dir=join(base,thread)
  await mkdir(dir,{recursive:true})
  const earlier=join(dir,'earlier.png')
  await writeFile(earlier,Buffer.from(pixel,'base64'))
  const collect=await trackOutput('codex',home,home)
  assert.equal(await collect(event(thread),true),undefined)
  assert.equal(codexThreadId(event('../outside')),null)
  assert.equal(codexThreadId(event('')),null)
  const other=randomUUID(),folder=join(base,other)
  await mkdir(folder)
  await writeFile(join(folder,'wrong.png'),'<svg>'+pixel+'</svg>')
  await link(earlier,join(folder,'linked.png'))
  assert.equal(await collect(event(other),true),undefined)
  assert.equal((await readFile(earlier)).toString('base64'),pixel)
  const grok=await trackOutput('grok',home,'isolated')
  await mkdir(join(home,'sessions','isolated'),{recursive:true})
  assert.equal(await grok(generated(earlier),true),undefined)
  await access(earlier)
})

test('Refuse malformed input before probing, never substitute providers, limit status checks to the installed agent',async()=>{
  let calls=0
  const api=createAvatarService(async()=>{calls++;return undefined})
  for(const input of [null,{},[],{...request,agent:'custom'},{...request,requestId:'../bad'},
    {...request,description:'  '},{...request,description:'a'.repeat(501)},{...request,description:'\x00'}]){
    assert.deepEqual(await api.generate(input),{ok:false,error:'failed'})
  }
  assert.equal(calls,0)
  assert.deepEqual(await api.generate(request),{ok:false,error:'unavailable'})
  assert.equal(calls,1)
  const installed:Installed={agent:'codex',home:tmpdir(),binary:'fake',env:{}}
  for(const enabled of [false,true]){
    const limited=createAvatarService(async name=>name==='codex'?installed:undefined,
      async (_tool,args)=>args[0]==='features'?exit('image_generation stable '+enabled):exit('',1))
    assert.deepEqual(await limited.agents(),[])
    assert.deepEqual(await limited.generate(request),{ok:false,error:enabled?'signed-out':'unavailable'})
  }
})

test('Timeout, cancellation and closing stop a run without handing off late output. Duplicate IDs are rejected',async t=>{
  const home=await homeDir(t)
  for(const stop of ['cancel','close','timeout']){
    const started=Promise.withResolvers<string>()
    const api=fake(home,async (_tool,_args,cwd,signal)=>{
      started.resolve(cwd)
      await new Promise(resolve=>{
        const timer=setTimeout(()=>resolve(null),1000)
        signal.addEventListener('abort',()=>{clearTimeout(timer);resolve(null)},{once:true})
      })
      return exit()
    },stop==='timeout'?250:3000)
    const work=api.generate(request)
    const cwd=await started.promise
    assert.deepEqual(await api.generate(request),{ok:false,error:'failed'})
    await api.cancel('unrelated')
    if(stop==='cancel')await api.cancel(request.requestId)
    if(stop==='close')api.close()
    assert.deepEqual(await work,{ok:false,error:stop==='timeout'?'timed-out':'canceled'})
    await assert.rejects(access(cwd))
  }
})

test('Errors are short codes, without leaking a provider response or confusing token counts with HTTP status',()=>{
  assert.equal(avatarRunFailure(exit('{"type":"error","message":"private 429"}',1)),'usage-limit')
  assert.equal(avatarRunFailure(exit('{"type":"turn.failed","error":{"message":"401"}}',1)),'signed-out')
  assert.equal(avatarRunFailure(exit('{"type":"usage","tokens":429}')),'no-image')
  assert.equal(avatarRunFailure(exit('',1)),'failed')
})
