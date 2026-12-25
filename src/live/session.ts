import {parseView,type ParsedView,type ViewNode} from './markup.ts'
import type {LiveView,ViewEvent,ViewFrame,ViewRequest} from './program.ts'

export type Evaluator=(request:ViewRequest,obsolete:()=>boolean)=>Promise<ViewFrame|undefined>
export type Snapshot={tree:ParsedView,state:string}
export type ChangeSet=Map<string,string|boolean>

// Reject empty demo shells and unresolved substitutions, including in reply text.
export function readFrame(frame?:ViewFrame):Snapshot|undefined {
  if(!frame||/\$\{[^}]*\}|\{[a-zA-Z_][a-zA-Z_0-9.]*\}|\b(?:NaN|Infinity|undefined)\b/.test(frame.markup))return
  const tree=parseView(frame.markup)
  if(tree)return {tree,state:frame.state}
}

function collect(nodes:ViewNode['children'],result:ViewNode[]){
  for(const node of nodes){
    if(typeof node==='string'||'disabled' in node.props||'readonly' in node.props)continue
    if(['input','textarea','select','button'].includes(node.tag))result.push(node)
    else collect(node.children,result)
  }
}

function trialValue(field:ViewNode,reverse=false):string|boolean{
  const {value='',type,min,max,step}=field.props
  if(type==='checkbox')return !('checked' in field.props)
  if(type==='number'||type==='range'){
    const amount=Number(value)
    const unit=Number(step)||1
    const delta=Math.max(3,Math.ceil(Math.abs(amount)/unit*.35))*unit
    const high=max===undefined?amount+delta:Math.min(Number(max),amount+delta)
    const low=min===undefined?Math.max(0,amount-delta):Math.max(Number(min),amount-delta)
    return String(reverse?low:high!==amount?high:low)
  }
  if(type==='time')return value==='14:30'?'12:00':'14:30'
  if(type==='date')return '2027-01-15'
  if(field.tag==='textarea'||field.tag==='input'&&(!type||type==='text'))return value+'a'
  return value
}

function effects(tree:ParsedView,name:string){
  return JSON.stringify(tree,function(key,value){
    if(key==='value'&&this.name===name)return undefined
    if(value?.tag==='details')return undefined
    return value
  })
}

// Probe the controls on isolated copies. A calculator that merely echoes the
// edited number has not actually updated the result. Allow conditional forms,
// discrete thresholds and controls that deliberately wait for a submit click.
export async function inspectView(view:LiveView,run:Evaluator,obsolete:()=>boolean,issue?:(kind:'click'|'input')=>void){
  const initial=await run(view,obsolete)
  const first=readFrame(initial)
  if(obsolete())return
  if(!first||!initial){
    if(/\bonclick\s*=/i.test(view.source))issue?.('click')
    return
  }
  const controls:ViewNode[]=[]
  collect(first.tree.nodes,controls)
  const buttons=controls.filter(c=>c.tag==='button')
  const needsInput=controls.some(c=>c.tag==='input'&&!['checkbox','radio','range'].includes(c.props.type)&&!c.props.value)
  if(!controls.length&&/\bevent\??\.(?:type|name|value)\b/.test(view.source)){
    issue?.('click')
    return
  }
  const trials=controls.filter(c=>c.tag!=='button').filter((f,i)=>i===0||f.props.type==='number'||f.props.type==='range').slice(0,6)
  for(const field of trials){
    const {name,value,type}=field.props
    const checkChange=!!first.tree.outputs.length&&!buttons.length&&!needsInput&&value!==undefined&&(type==='number'||type==='range')
    let unchanged=0
    for(const reverse of [false,true]){
      const sample=trialValue(field,reverse)
      if(reverse&&(sample===value||sample===trialValue(field)))continue
      const event:ViewEvent={name,type:'input',value:sample}
      const trial=await run({source:view.source,state:first.state,event},obsolete)
      const next=readFrame(trial)
      if(obsolete())return
      if(!next||!trial){issue?.('input');return}
      if(!checkChange||effects(next.tree,name)!==effects(first.tree,name)){unchanged=0;break}
      if(sample!==value)unchanged++
    }
    if(unchanged){issue?.('input');return}
  }
  // The first button may be an unavailable direction or an already selected
  // cell. Test other enabled buttons before deciding that nothing responds.
  if(buttons.length&&!needsInput){
    for(const button of buttons.slice(0,4)){
      const event:ViewEvent={type:'click',name:button.props.name,value:button.props.value||''}
      const trial=await run({source:view.source,state:first.state,event},obsolete)
      if(obsolete())return
      if(trial&&readFrame(trial)&&trial.markup!==initial.markup)return first
    }
    issue?.('click')
    return
  }
  return first
}


// Input is echoed synchronously. The worker serializes clicks, coalesces
// consecutive edits to one field and only publishes a complete, current frame.
export function startView(view:LiveView,run:Evaluator,publish:(frame:Snapshot|undefined,edited:boolean)=>void){
  let active=true
  let ready=false
  let busy=false
  let state=view.state
  let published=state
  const queue:ViewEvent[]=[]
  const obsolete=()=>!active
  async function drain(){
    if(!ready||busy||!active)return
    busy=true
    while(queue.length&&active){
      const event=queue.shift()!
      const result=readFrame(await run({source:view.source,state,event},obsolete))
      if(!active)return
      if(!result){
        queue.length=0
        state=published
        publish(undefined,true)
        break
      }
      state=result.state
      if(!queue.length){published=state;publish(result,true)}
    }
    busy=false
  }
  // The program has already passed its trial at generation time. A user's
  // saved inputs may legitimately land on a plateau or an incomplete form.
  void run(view,obsolete).then(readFrame).then(frame=>{
    if(!active)return
    published=state=frame?.state
    ready=!!frame
    publish(frame,false)
    void drain()
  })
  return {
    edit(event:ViewEvent){
      if(!active||!ready)return
      const last=queue.at(-1)
      if(event.type==='input'&&last?.type==='input'&&last.name===event.name)queue.pop()
      queue.push(event)
      void drain()
    },
    dispose(){active=false;queue.length=0},
  }
}
