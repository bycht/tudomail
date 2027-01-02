import clsx from 'clsx'
import {tr,type Message} from '../i18n.ts'
import type {Task} from '../board.ts'
import {Icon,type IconName} from '../design/icons.tsx'
import {Badge,Btn,Ib} from '../ui/parts.tsx'
import {Face,useWho} from '../ui/Face.tsx'
import {finishCard} from '../done.ts'
import {open} from '../nav.ts'
import {kindMenu,laterMenu} from '../menus.ts'
import {replyTo} from '../pen.ts'
import {updateLetters,useData} from '../store.ts'
import {change} from '../stage.ts'
import {look,useView,view} from '../view.ts'
import {momentOf,type DoubtKind} from './spec.ts'
import {spaced} from './words.ts'
import {dateOf,inText,pastWords,weekdayOf} from '../when.ts'
import {gistOf} from './bodies.tsx'
import {prepareAgain} from '../assistant.ts'
import {toast} from '../toast.ts'

// Shown instead of a card that could not be made with confidence: what is wrong, the line
// from the email, and at most three ways on. Nothing is guessed.
type Look={icon:IconName,tone?:'is-warn'|'is-bad',say:Message}
const looks:Record<DoubtKind,Look>={
  unsure:{icon:'QuestionMarkCircle',tone:'is-warn',say:'Not sure what this asks for'},
  missing:{icon:'CalendarDays',tone:'is-warn',say:'The email does not say which day'},
  mismatch:{icon:'ExclamationTriangle',tone:'is-warn',say:'The date does not match'},
  sum:{icon:'ExclamationTriangle',tone:'is-warn',say:'The amounts do not add up'},
  late:{icon:'Clock',tone:'is-bad',say:'Too late'},
  gone:{icon:'Trash',tone:'is-bad',say:'The email was deleted somewhere else'},
  slow:{icon:'Sparkles',say:'AI read this for two minutes without finishing. Here is the email'},
  paused:{icon:'Sparkles',say:'AI is paused, so there is no card for this one'},
  long:{icon:'DocumentText',say:'Very long. AI only read the first 6,000 characters'},
  secret:{icon:'LockClosed',say:'This looks like it holds a password, so AI did not get it'},
}
/** Yellow on the words that are really in the email. */
export function Marked({text,marks}:{text:string,marks?:string[]}){
  const show=useData(s=>s.marks),found=show?marks?.filter(m=>m&&text.includes(m)).sort((a,b)=>b.length-a.length):undefined
  if(!found?.length)return <>{text}</>
  const parts=text.split(new RegExp('('+found.map(m=>m.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')'))
  return <>{parts.map((part,i)=>i%2?<mark key={i} className="tk-mark">{part}</mark>:part)}</>
}
type Act={label:string,pri?:boolean,go:(e:React.MouseEvent<HTMLElement>)=>void}
export function Doubtful({task,docked}:{task:Task,docked?:boolean}){
  const {id,letter:l,kind,spec}=task,doubt=task.doubt!,{icon,tone,say}=looks[doubt.why],who=useWho(l)
  const hold=useView(v=>v.menu?.owner===id),now=useView(v=>v.now)
  const see=()=>open(id,look().tab),answers=spec.answers
  const ask=(label:string,text:string):Act=>({label,go:()=>replyTo(l,answers?.[0]?.text&&doubt.why==='missing'?answers[0].text:text)})
  const leave:Act={label:tr('Leave it'),go:()=>finishCard(id,tr('let it go'))}
  const sure:Act['go']=()=>change(()=>{updateLetters([id],{sure:true,...(l.plan?.spec?{}:{added:Date.now()})})},'board')
  const day=momentOf(spec.start??spec.due)
  const acts:Act[]=kind==='code'?docked?[]:[{label:tr('Read the email'),pri:true,go:see}]:doubt.why==='unsure'?[{label:tr('Yes'),go:sure},{label:tr('Other kind'),go:e=>kindMenu(e.currentTarget,id)},{label:tr('Not needed'),go:()=>finishCard(id,tr('nothing to do'))}]:
    doubt.why==='missing'?[ask(tr('Ask which day'),tr('Sounds good, which day suits you?')),{label:tr('Fill in'),go:e=>view({popup:{kind:'when',at:boxOf(e.currentTarget),title:tr('Which day'),go:t=>{
      change(()=>{updateLetters([id],x=>({...x,sure:true,...(x.plan?.spec?{plan:{...x.plan,doubt:undefined,spec:{...x.plan.spec,start:local(t),due:local(t)}}}:{}) }));view({popup:undefined})},'board')}}})}]:
    doubt.why==='mismatch'?[ask(tr('Ask them'),day===undefined?tr('Hello, could you confirm the date?'):tr('Hello, could you confirm the date? {0} is a {1}.',dateOf(day,now),weekdayOf(day))),...(day===undefined?[]:[{label:tr('Use {0}',dateOf(day,now)),go:sure}])]:
    doubt.why==='sum'?[ask(tr('Ask them'),tr('Hello, {0}. Which one is right? Thank you.',(doubt.say||'').replace(/[。.]$/,''))),...(docked?[]:[{label:tr('Read the email'),go:see}])]:
    doubt.why==='late'?[{label:tr('Answer late'),go:()=>replyTo(l,tr('Sorry for the late answer. ')+(answers?.[0]?.text||''))},leave]:
    doubt.why==='gone'?[{label:tr('Remove'),go:()=>finishCard(id,tr('let it go'))}]:
    doubt.why==='slow'?[{label:tr('Read it again'),go:()=>{prepareAgain(id);toast(tr('AI is reading it again'),{icon:'Sparkles'})}},...(docked?[]:[{label:tr('Read the email'),go:see}])]:
    doubt.why==='paused'?[...(docked?[]:[{label:tr('Read the email'),go:see}]),{label:tr('Take a look'),go:()=>view({settings:'ai'})}]:
    [...(docked?[]:[{label:tr('Read the email'),go:see}]),leave]
  const seen=acts.some(a=>a.label===tr('Read the email'))||docked
  const text=doubt.quotes?.length?doubt.quotes.join(' … '):spec.note||gistOf(l)
  const title=doubt.why==='late'&&day!==undefined?(spec.mode==='at'?tr('Too late, it was{0}',spaced(inText(pastWords(spec.start??spec.due,now)))):tr('Too late, it was due{0}',spaced(inText(pastWords(spec.due??spec.start,now))))):doubt.say||tr(say)
  return <section className={clsx('tk-card is-safe',doubt.why==='gone'&&'is-gone',hold&&'is-up')}>
    <header className="tk-top"><span className="tk-who" data-f={docked?undefined:'who-'+id} data-fit=""><Face who={who} size={36}/>{l.plan?.spec&&<Badge kind={kind}/>}</span>
      <h2>{task.title}</h2><time className={task.soon?'tk-soon':undefined}>{task.when}</time><p>{who.name}</p></header>
    <p className={clsx('tk-since',tone)}><Icon name={icon} size={14}/>{title}</p>
    <p className="tk-quote"><Marked text={text} marks={doubt.quotes||l.marks}/></p>
    <footer className="tk-foot">{acts.map((a,i)=><Btn key={a.label} tone={a.pri&&!i?'pri':undefined} onClick={a.go}>{a.label}</Btn>)}
      {doubt.why!=='gone'&&<span className="tk-tools">{!seen&&<Ib icon="Envelope" label={tr('Read the email')} onClick={see}/>}
        <Ib icon="Clock" label={tr('Later')} aria-expanded={hold} onClick={e=>laterMenu(e.currentTarget,[id],id)}/><Ib icon="Check" className="is-tick" label={tr('Finished')} onClick={()=>finishCard(id,tr('ticked off by you'))}/></span>}</footer>
  </section>
}
export const boxOf=(el:Element)=>{const r=el.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}}
export function local(t:number){
  const d=new Date(t)
  return new Date(t-d.getTimezoneOffset()*60_000).toISOString().slice(0,16)
}
