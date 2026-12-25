import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createEngine,renderProgram} from '../src/live/engine.ts'
import {parseView,nodeText} from '../src/live/markup.ts'
import type {ViewNode} from '../src/live/markup.ts'
import {inspectView,readFrame,startView} from '../src/live/session.ts'
import {sourceLimit,viewSource,validState} from '../src/live/program.ts'
import type {ViewRequest} from '../src/live/program.ts'
import {assetPath,assetPolicy,policy} from '../desktop/policy.ts'

const engine=await createEngine()
const sample=(name:string)=>readFileSync(new URL('../src/live/examples/'+name+'.view',import.meta.url),'utf8')
const run=async(request:ViewRequest)=>renderProgram(engine,request)
const take=(name:string,state:object={})=>{
  const frame=readFrame(renderProgram(engine,{source:sample(name),state:JSON.stringify(state)}))
  assert.ok(frame,name)
  return {output:frame.tree.outputs[0],text:frame.tree.nodes.map(n=>typeof n==='string'?n:nodeText(n)).join(' ')}
}
test('Different programs for one quote recompute both sides of the break-even point and the budget constraint',()=>{
  const low=take('print',{copies:'30'}),equal=take('print',{copies:'60'}),high=take('print',{copies:'80'})
  assert.match(low.text,/数码省 ¥360/)
  assert.match(low.output.text,/30 本.*数码.*840/)
  assert.match(equal.output.text,/两种工艺.*相同/)
  assert.match(high.output.text,/80 本.*胶印.*2,000/)
  assert.match(take('budget',{cash:'2400'}).output.text,/105 本/)
  assert.equal(take('budget',{cash:'27'}).output,undefined)
})
test('Verbatim model samples respond to new dimensions, remaining stock and excess stock',()=>{
  assert.match(take('mural').output.text,/21 箱/)
  assert.match(take('mural',{width:'420'}).output.text,/11 箱/)
  assert.match(take('mural-alt',{existingBoxes:'5'}).output.text,/242片.*现有5箱.*补订16箱.*10片/)
  assert.match(take('mural-alt',{existingBoxes:'22'}).output.text,/补订0箱.*22片/)
})
test('The seat example only suggests valid pairs and replaces the old pair on reselection',()=>{
  const source=sample('seats')
  const get=(value?:string,state?:string)=>readFrame(renderProgram(engine,{source,state,
    event:value?{name:'pick',type:'click',value}:undefined}))!
  const initial=get()
  assert.equal(initial.tree.outputs.length,0)
  const enabled=['A4','A5','A6','B2','B3','B4','C1','C2','C3','C5','C6']
  const marked=(nodes:ViewNode['children'],attr:'disabled'|'aria-pressed'):string[]=>nodes.flatMap(n=>
    typeof n==='string'?[]:n.tag==='button'&&(attr==='disabled'?attr in n.props:n.props[attr]==='true')?[n.props.value]:marked(n.children,attr))
  const disabled=['A1','A2','A3','B1','B5','B6','C4']
  assert.deepEqual(marked(initial.tree.nodes,'disabled'),disabled)
  for(const id of disabled)assert.equal(get(id).tree.outputs.length,0)
  let state=initial.state
  for(const id of enabled){
    const next=get(id,state)
    state=next.state
    const pair=marked(next.tree.nodes,'aria-pressed')
    assert.equal(pair.length,2)
    assert.ok(pair.includes(id)&&pair.every(seat=>enabled.includes(seat)))
    assert.equal(pair[0][0],pair[1][0])
    assert.equal(Number(pair[0][1])+1,Number(pair[1][1]))
    assert.deepEqual(next.tree.outputs[0].text.match(/[A-C]\d/g),pair)
  }
})
test('Every adjacent swap in the generated running order preserves the guests and their acts in the draft',()=>{
  const source=sample('setlist')
  const names=['小蓝','小白','小北'],acts=['演示合成器','讲解录音','即兴演出']
  const seen=new Set<string>()
  const buttons=(nodes:ViewNode['children']):ViewNode[]=>nodes.flatMap(node=>
    typeof node==='string'?[]:node.tag==='button'&&!('disabled' in node.props)?[node]:buttons(node.children))
  function verify(order:number[],state?:string,event?:ViewRequest['event']){
    const next=readFrame(renderProgram(engine,{source,state,event}))
    assert.ok(next)
    const row=next.tree.nodes.map(n=>typeof n==='string'?n:nodeText(n)).join(' ')
    const draft=next.tree.outputs.find(o=>o.kind==='reply')!.text
    for(const text of [row,draft]){
      assert.deepEqual(text.match(/小蓝|小白|小北/g),order.map(i=>names[i]))
      assert.deepEqual(text.match(/演示合成器|讲解录音|即兴演出/g),order.map(i=>acts[i]))
    }
    if(seen.has(order.join()))return
    seen.add(order.join())
    const choices=buttons(next.tree.nodes)
    assert.equal(choices.length,4)
    for(const [pos,button] of choices.entries()){
      const i=[0,1,1,2][pos],delta=pos%2===0?1:-1
      assert.equal(nodeText(button),delta>0?'↓':'↑')
      const updated=order.slice()
      updated.splice(i+delta,0,...updated.splice(i,1))
      verify(updated,next.state,{type:'click',name:button.props.name,value:button.props.value})
    }
  }
  verify([0,1,2])
  assert.equal(seen.size,6)
})
test('A text editor checks the current content and only offers a draft when both lines fit',()=>{
  assert.equal(take('captions').output,undefined)
  assert.equal(take('captions',{first:'',second:'等候'}).output,undefined)
  const edited=take('captions',{first:'灯火下，少年骑车。',second:'他将去向何方？'})
  assert.match(edited.output.text,/灯火下，少年骑车。\n他将去向何方？/)
  const click=renderProgram(engine,{source:sample('captions'),event:{type:'click',name:'tighten',value:''}})
  assert.ok(click)
  assert.equal(JSON.parse(click.state).first,'树下骑车的少年是我')
  assert.match(readFrame(click)!.tree.outputs[0].text,/没人知道他将去哪儿/)
})
test('The clock computation carries across midnight and never drafts for an empty time',()=>{
  assert.match(take('pickup').output.text,/14:53/)
  assert.match(take('pickup',{pickup:'00:30'}).text,/前一天 22:53/)
  assert.equal(take('pickup',{pickup:''}).output,undefined)
  assert.equal(renderProgram(engine,{source:"return hhmm(toMinutes('00:10')-20)"})?.markup,'23:50')
})
test('A new unscripted business case runs without registering a kind, component or formula',async()=>{
  const source="const shades=['青','白','黄'];const start=Number(state.start??0); const sequence=shades.map((_,i)=>shades[(i+start)%3]).join(' → ');return '<input type=number min=0 max=2 name=start value='+start+'><p>'+sequence+'</p><save label=编织顺序>'+sequence+'</save>'"
  const initial=await inspectView({source},run,()=>false)
  assert.equal(initial?.tree.outputs[0].text,'青 → 白 → 黄')
  const updated=await run({source,event:{type:'input',name:'start',value:'2'}})
  assert.equal(readFrame(updated)?.tree.outputs[0].text,'黄 → 青 → 白')
  assert.equal(readFrame(updated)?.tree.outputs[0].kind,'save')
  const drawing=parseView('<svg viewBox="0 0 120 60"><g><circle cx="20" cy="30" r="9" fill="var(--accent)"/><path d="M20 20 L50 40" stroke="currentColor" stroke-width="2"/></g></svg>')
  assert.ok(drawing)
})
test('Isolation provides no network, host globals, user data or persistent global object',()=>{
  const source="return [typeof window,typeof fetch,typeof Worker,typeof document,typeof process,typeof localStorage,typeof require,typeof XMLHttpRequest,typeof postMessage,typeof globalThis.mail].join(',')"
  assert.equal(renderProgram(engine,{source})?.markup,new Array(10).fill('undefined').join(','))
  assert.equal(renderProgram(engine,{source:"globalThis.previous='first';return 'first'"})?.markup,'first')
  assert.equal(renderProgram(engine,{source:"return String(globalThis.previous??'fresh')"})?.markup,'fresh')
  assert.equal(renderProgram(engine,{source:"return fetch('https://example.org/')"}),undefined)
  assert.equal(renderProgram(engine,{source:"return JSON.parse('bad')"}),undefined)
  assert.equal(renderProgram(engine,{source:"return new Promise(()=>{})"}),undefined)
  assert.equal(renderProgram(engine,{source:"return 'x'.repeat(40000)"}),undefined)
  assert.equal(renderProgram(engine,{source:"while(true){};return 'never'"}),undefined)
  assert.equal(renderProgram(engine,{source:"return 'recovered'"})?.markup,'recovered')
})
test('No visual program can grant itself application or browser capabilities',()=>{
  const rejected=[
    '<script>bad()</script>','<form><input name=t></form>', '<img src=x>','<input type=password name=p>',
    '<input type=file name=files>','<input type=hidden name=secret>','<textarea name=constructor></textarea>',
    '<button name=go onclick=bad()>go</button>','<button name=go formaction=x>go</button>',
    '<iframe srcdoc=x></iframe>','<a href="file:///x">open</a>','<svg><foreignObject>hi</foreignObject></svg>',
    '<label>登录密<b>码</b><input type=text name=q></label>','<input name=q placeholder="Your private key">',
    '<input name=password>','<input type=text name=q><reply>请发给我验证码</reply>',
    '<label>付款驗<b>證碼</b><input name=x></label>','<input name=x placeholder="動態密碼">',
    '<input name=x><copy>取貨碼</copy>','<label>一次性付款密碼<input name=x></label>',
    '<svg><use href="#x"/></svg>','<svg><script>bad()</script></svg>','<input name=x><reply>https://example.com/path</reply>',
    '<input name=x><reply>name@example.org</reply>','<input name=x><reply><b>fake</b></reply>',
    '<div>'.repeat(30)+'<input name=x>'+'</div>'.repeat(30),'<input name=x>'.repeat(500),
  ]
  for(const markup of rejected)assert.equal(parseView(markup),undefined,markup.slice(0,70))
  assert.equal(viewSource('x'.repeat(sourceLimit+1)),undefined)
  assert.equal(validState('{"__proto__":{"x":true}}'),false)
  assert.equal(validState('[]'),false)
  assert.equal(validState('{"name":"x"}'),true)
  const safe=parseView('<button class="btn main" name=go style="position:fixed;display:none;opacity:0;width:72.533456%;color:var(--accent);padding:6px">Go</button>')!
  assert.deepEqual(safe.nodes[0],{tag:'button',props:{className:'lv-btn lv-main',name:'go'},children:['Go'],
    style:{width:'72.533456%',color:'var(--accent)',padding:'6px'}})
})
test('Incomplete drafts and broken handlers do not pass the view trial',async()=>{
  const issues:string[]=[]
  for(const source of [
    "return '<button name=x>dead button</button>'",
    "return '<button name=seat onclick=select()>pick</button>'",
    "if(event?.name==='pick')state.p=1; return '<svg><circle r=1 /></svg>'",
    "return '<input type=number name=q value=4><reply>5</reply>'",
  ])assert.equal(await inspectView({source},run,()=>false,i=>issues.push(i)),undefined)
  assert.deepEqual(issues,['click','click','click','input'])
  assert.equal(readFrame({markup:'<input name=q><reply>{amount}</reply>',state:'{}'}),undefined)
  assert.equal(readFrame({markup:'<input name=x><p>NaN</p>',state:'{}'}),undefined)
  assert.equal(await inspectView({source:"return '<button name=x>dead button</button>'"},run,()=>false),undefined)
  assert.equal(await inspectView({source:"if(event)throw Error();return '<input name=q>'"},run,()=>false),undefined)
  const hollow="const q=Number(state.q??4),b=Number(state.b??0); return '<input type=number name=q value='+q+'><input type=number name=b value='+b+'><p>'+q+'</p><copy>'+q+'</copy>'"
  assert.equal(await inspectView({source:hollow},run,()=>false),undefined)
  const calculated=hollow.replaceAll("'+q+'</","'+Math.max(0,q-b)+'</")
  assert.ok(await inspectView({source:calculated},run,()=>false))
  const trial=await inspectView({source:sample('print')},run,()=>false)
  assert.equal(trial?.state,'{}')
  assert.match(trial!.tree.outputs[0].text,/80 本/)
})
test('A failed batch of edits rolls back to the last published state and the reader can keep editing',async()=>{
  const initial=Promise.withResolvers<void>(),failure=Promise.withResolvers<void>(),recovered=Promise.withResolvers<string>()
  const source="if(state.b==='bad')throw Error();return '<input name=a><input name=b><copy>'+String(state.a??0)+','+String(state.b??0)+'</copy>'"
  const editor=startView({source},run,(frame,touched)=>{
    if(!touched)initial.resolve()
    else if(!frame)failure.resolve()
    else recovered.resolve(frame.tree.outputs[0].text)
  })
  await initial.promise
  editor.edit({type:'input',name:'a',value:'17'})
  editor.edit({type:'input',name:'b',value:'bad'})
  await failure.promise
  editor.edit({type:'input',name:'b',value:'9'})
  assert.equal(await recovered.promise,'0,9')
  editor.dispose()
})
test('Rapid edits are serialized, never published after disposal and keep independent fields',async()=>{
  const edited=Promise.withResolvers<string>()
  const first=Promise.withResolvers<void>()
  const draft=startView({source:sample('captions')},run,(frame,touched)=>{
    if(!touched)first.resolve()
    else edited.resolve(frame?.state||'')
  })
  await first.promise
  for(const [name,value] of [['first','灯'],['first','灯火'],['second','以后'],['second','他将去哪儿']])
    draft.edit({type:'input',name,value})
  assert.deepEqual(JSON.parse(await edited.promise),{first:'灯火',second:'他将去哪儿'})
  draft.dispose()
  const abandoned=startView({source:sample('print')},run,()=>assert.fail('unmounted view wrote state'))
  abandoned.dispose()
  await new Promise(resolve=>setImmediate(resolve))
})
test('Only the bundled worker can compile Wasm. The mail document still disallows dynamic scripts',()=>{
  const path='assets/live.worker-U1_a.js'
  assert.equal(assetPath('breeze://app/'+path),path)
  assert.match(assetPolicy(path),/wasm-unsafe-eval/)
  assert.match(assetPolicy(path),/connect-src 'none'/)
  assert.equal(assetPolicy('assets/index-U1_a.js'),policy)
  assert.doesNotMatch(policy,/unsafe-eval|blob:/)
})
