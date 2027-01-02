import type {CSSProperties,ReactNode} from 'react'
import clsx from 'clsx'
import {formatTime,language,tr,type Language} from '../i18n.ts'
import type {Inbox,Letter} from '../model.ts'
import {Icon,type IconName} from '../design/icons.tsx'
import {Count,Ib,Mark,Seg,Switch} from '../ui/parts.tsx'
import {shortName,tasksOn,type Task} from '../board.ts'
import {sourceKey} from '../model.ts'
import {calendarDay} from '../schedule.ts'
import {clockOf,dateOf,dayWord,daysSince,daysUntil,inText,isToday,moment,weekdayOf} from '../when.ts'
import {hasClock,momentOf,optionLabel,phraseOf,seatRow,type CardKind,type CardSpec,type Row} from './spec.ts'
import {figure,listed,money,spaced,spacedEnd,span} from './words.ts'
import type {CardState,Choices,Sure} from './state.ts'
import {Album,BankCard,Barcode,Coins,coinStacks,Dial,Laptop,MapStrip,MoonMark,Route,Shop,Signed,Stage,SunArc} from './art.tsx'
import {DayBar} from './DayBar.tsx'
import {Picture} from './Picture.tsx'
import {slowClock} from '../banner.ts'

// The picture, the controls and the answers of each kind of card. Words are for people:
// every reply is a full sentence the reader can edit before it goes.
export type Action={
  key?:string
  label:string
  text?:string
  original?:string
  icon?:IconName
  bad?:boolean
  on?:boolean
  off?:boolean
  sure?:Sure
  go?:(e:React.MouseEvent<HTMLElement>)=>void
}
export type Body={
  figure:ReactNode
  answers:Action[]
  /** Nothing here is urgent enough for a blue button. */
  soft?:boolean
  /** Replies do not become tabs above the text field. */
  lone?:boolean
  /** What was picked, for Done and the message at the bottom. */
  how?:string
  hint?:string
  when?:string
  reasons?:{label:string,on:boolean,go:()=>void}[]
  clips?:string
}
export type Ctx={
  task:Task,spec:CardSpec,l:Letter,s:CardState,v:Choices,now:number,box:Inbox
  keep:(patch:Partial<CardState>,still?:boolean)=>void
  set:(patch:Partial<Choices>,still?:boolean)=>void
  write:(pick:string,text:string,original?:string)=>void
  finish:(how:string,result?:'Done'|'Skipped'|'Applied'|'Kept')=>void
  site:(label:string,done:string,how?:string,then?:Partial<Choices>)=>Action
  copy:(key:string,label:string,text:string)=>Action
  calendar:()=>Action
  bell:()=>Action
  addFile:(index:number)=>void
  saveDay:(index:number)=>void
  saveDays:()=>void
  planAt:(time:number)=>void
  apply:()=>void
  unsubscribe:()=>void
  route:()=>void
}
const fill=(template:string|undefined,choice:string)=>template?template.replace('{choice}',()=>choice):choice
const day=(row:Row|undefined)=>momentOf(row?.at)
const leaf=(t:number)=>({n:new Date(t).getDate(),week:weekdayOf(t)})
const cells=(rows:Row[],now:number)=>rows.map((r,i)=><div key={i}><dt>{r.label}</dt><dd>{r.value||rowMoment(r,now)}</dd></div>)
function rowMoment(r:Row,now:number){
  const t=day(r)
  return t===undefined?r.note||'':hasClock(r.at)?moment(t,now):dayWord(t,now)
}
const small=(r:Row,now:number)=>r.value||r.note||rowMoment(r,now)
/** "2 PM", "下午 2 点半", "14 時半". */
export function spoken(hour:number,lang:Language=language()){
  const whole=Math.floor(hour),half=hour%1>0
  if(lang==='en')return formatTime(+new Date(2027,0,4,whole,half?30:0),{hour:'numeric',...(half?{minute:'2-digit'}:{})},'en')
  if(lang==='ja')return whole+' 時'+(half?'半':'')
  return (hour<12?'上午 ':hour<13?'中午 ':hour<18?'下午 ':'晚上 ')+(hour<13?whole:whole-12)+' 点'+(half?'半':'')
}
/** The language the other side reads, going by the answer that was written for them. */
const heardIn=(text:string):Language=>/[\u3040-\u30ff]/.test(text)?'ja':/\p{Script=Han}/u.test(text)?'zh-CN':'en'
const dayNumber=(t:number)=>language()==='zh-CN'?new Date(t).getDate()+' 日':formatTime(t,{day:'numeric'})
const hourText=(h:number)=>language()==='en'?clockOf(+new Date(2027,0,4,Math.floor(h),h%1?30:0)):Math.floor(h)+':'+(h%1?'30':'00')
const Fig=({children,style}:{children:ReactNode,style?:CSSProperties})=><div className="tk-fig" style={style}>{children}</div>
const Amount=({n,unit,className}:{n:string|number,unit?:string,className?:string})=>{
  // A currency sign goes in front, a word behind.
  const sign=unit&&/^[¥￥$€£]$/.test(unit),text=typeof n==='number'?figure(n):n,plus=text.startsWith('+')?'+':''
  return <span className={clsx('tk-amt',className)}>{plus}{sign?unit:''}{text.slice(plus.length)}{unit&&!sign?<span className="tk-unit">{unit}</span>:null}</span>
}
function Todo({rows,ticks,flip}:{rows:{label:string,note?:string}[],ticks?:boolean[],flip:(i:number)=>void}){
  return <ul className="tk-todo">{rows.map((r,i)=><li key={i}><button type="button" aria-pressed={!!ticks?.[i]} onClick={()=>flip(i)}>
    <i><Icon name="Check" size={12}/></i><span>{r.label}</span>{r.note&&<small>{r.note}</small>}</button></li>)}</ul>
}
const flipAt=(list:boolean[]|undefined,i:number,n:number)=>Array.from({length:n},(_,k)=>k===i?!list?.[k]:!!list?.[k])
const answer=(c:Ctx,i:number,key:string,label:string,text:string):Action=>{
  const a=c.spec.answers?.[i]
  return {key,label:a?.label||label,text:a?.text||text,original:a?.original}
}
const steps=(rows:Row[],now:number,now_:IconName)=><ol className="tk-track">{rows.map((r,i)=><li key={i} className={r.state==='done'?'is-ok':r.state==='now'?'is-now':undefined}>
  {r.state==='now'&&<Icon name={now_}/>}<b>{r.label}</b><small>{r.value||rowMoment(r,now)}</small></li>)}</ol>

const bodies:{[K in CardKind]:(c:Ctx)=>Body}={
  rsvp(c){
    const {spec,s,v,l}=c,start=momentOf(spec.start)!,end=momentOf(spec.end)??start+3600_000
    const base=new Date(start).getHours()+(new Date(start).getMinutes()>=30?.5:0),long=Math.max(.5,(end-start)/3600_000)
    const pick=s.phase==='write'?s.pick:'',hour=v.hour??base,shown=pick==='move'?hour:base
    const first=Math.min(9,Math.floor(base)),when=dayWord(start,c.now)
    const moved=(h:number):[string,string?]=>h===base?[c.spec.answers?.[1]?.text||tr('I’m busy then. Could we find another time?'),c.spec.answers?.[1]?.original]:
      [fill(spec.template||tr('I’m busy then. Could we move it to {choice}?'),spoken(h)),spec.wire&&fill(spec.wire,spoken(h,heardIn(spec.wire)))]
    const list=[answer(c,0,'yes',tr('Join'),tr('{0} works for me. See you then!',when+' '+spoken(base))),
      {...answer(c,1,'move',tr('New time'),''),text:moved(hour)[0],original:moved(hour)[1]},
      answer(c,2,'no',tr('Decline'),tr('I can’t make it this time. Could you send me the notes?'))]
    const to=(h:number)=>{
      const next=Math.max(first,Math.min(first+12-long,Math.round(h*2)/2))
      if(pick==='move'&&next===hour)return
      const [text,original]=moved(next)
      c.keep({v:{...v,hour:next},phase:'write',pick:'move',...(s.ai||pick!=='move'?{text,original,ai:true}:{})})
    }
    const place=(h:number)=>Math.max(0,Math.min(100,(h-first)/12*100))+'%'
    // Other plans of the same day, as far as the cards know them.
    const busy=tasksOn(c.box.letters,c.now).filter(t=>t.id!==c.task.id&&t.spec.start&&hasClock(t.spec.start)&&calendarDay(momentOf(t.spec.start)!)===calendarDay(start)).slice(0,2)
    const at=(t:number)=>new Date(t).getHours()+new Date(t).getMinutes()/60,wide=(a:number,b:number)=>parseFloat(place(b))-parseFloat(place(a))+'%'
    // Both times roll when they change, so they stand apart from the words between them.
    const between=tr('{0} to {1}','\n','\n').split('\n')
    return {soft:true,answers:list,how:pick==='yes'?list[0].label:pick==='move'?tr('moved to {0}',hourText(hour)):pick==='no'?list[2].label:undefined,
      figure:<Fig><div className="tk-facts"><span><Icon name="Clock" lit/><span>{between[0]}<Count as="span" className="" n={hourText(shown)}/>{between[1]}<Count as="span" className="" n={hourText(shown+long)}/>{between[2]}</span></span>{spec.place&&<span><Icon name="MapPin" lit/>{spec.place}</span>}</div>
        <DayBar hour={shown} first={first} long={long} off={pick==='no'} onMove={to} label={tr('{0}, change it with the arrow keys',hourText(shown))} letter={[...l.from][0]?.toUpperCase()??''}>
          {busy.map(t=>{
            const from=at(momentOf(t.spec.start)!),until=t.spec.end?at(momentOf(t.spec.end)!):from+1.5
            return <span key={t.id} className="tk-busy" style={from+until>first*2+12?{right:`max(2px, ${100-parseFloat(place(until))}%)`,width:wide(from,until)}:{left:`calc(${place(from)} + 2px)`,width:wide(from,until)}}>{t.spec.place&&t.kind==='seats'?t.spec.place:shortName(t.letter.from)}</span>
          })}</DayBar>
        <div className="tk-axis" aria-hidden="true">{[0,3,6,9,12].map(n=><span key={n}>{first+n}</span>)}</div></Fig>}
  },
  slots(c){
    const {spec,s,now}=c,rows=spec.rows!,on=(label:string)=>s.phase==='write'&&s.pick===label
    // Older cards carry a full reply with each option.
    const own=spec.answers&&spec.answers.length===rows.length&&spec.answers.every((a,i)=>a.label===rows[i].label)
    const sun=(r:Row)=>{
      const t=day(r)
      if(hasClock(r.at))return Math.max(0,Math.min(1,(new Date(t!).getHours()-6)/13))
      return /上午|早|朝|午前|morning/i.test(r.label)?.28:/下午|午后|午後|afternoon/i.test(r.label)?.7:/晚|夜|evening|night/i.test(r.label)?.98:undefined
    }
    return {soft:true,lone:true,how:s.pick==='other'?spec.answers?.[0]?.label||tr('Other time'):s.pick,
      figure:<Fig><div className="tk-slots" role="group" aria-label={tr('Choose a time')}>{rows.map((r,i)=>{
        const t=day(r),at=sun(r)
        return <button key={i} className="tk-slot" type="button" aria-pressed={on(r.label)} onClick={()=>c.write(r.label,own?spec.answers![i].text:fill(spec.template,r.label),own?spec.answers![i].original:undefined)}>
          <span><b>{r.label}</b>{t!==undefined&&<small>{hasClock(r.at)?moment(t,now):dateOf(t,now)}</small>}</span>{at!==undefined&&<SunArc at={at}/>}</button>
      })}</div></Fig>,
      answers:own?[]:[answer(c,0,'other',tr('Other time'),tr('None of these times work for me. Is there another one?'))]}
  },
  moved(c){
    const [a,b]=c.spec.rows!,was=day(a)!,next=day(b)!,line=(r:Row,t:number)=>hasClock(r.at)?clockOf(t):dayWord(t,c.now)
    const list=[answer(c,0,'yes',tr('Works'),tr('{0} works for me, thanks for letting me know.',moment(next,c.now))),answer(c,1,'no',tr('Another'),tr('That time doesn’t work for me. Is there another one?'))]
    return {soft:true,answers:list,how:c.s.pick==='no'?list[1].label:list[0].label,
      figure:<Fig><div className="tk-moved"><span className="tk-leaf is-old"><b>{leaf(was).n}</b><small>{leaf(was).week}</small></span><p><small>{tr('before')}</small><del>{line(a,was)}</del></p>
        <span className="tk-way" aria-hidden="true"/><span className="tk-leaf is-main"><b>{leaf(next).n}</b><small>{leaf(next).week}</small></span><p><small>{tr('now')}</small><b>{line(b,next)}</b></p></div></Fig>}
  },
  approve(c){
    const {spec,s}=c,rows=spec.rows!.filter(r=>r.amount!==undefined),total=money(spec.amount!,spec.unit)
    const why=[tr('No invoice'),tr('Over budget'),tr('Filled in wrong')],back=(r:string)=>fill(spec.template||tr('I’m sending this back: {choice}. Please send it again once it’s sorted. Thanks.'),r)
    const no=s.phase==='write'&&s.pick==='no',yes=answer(c,0,'yes',tr('Approve'),tr('Approved, please file {0}.',total))
    return {answers:[yes,{key:'no',label:tr('Send back'),text:back(why[0])}],how:s.pick==='no'?tr('Send back'):yes.label,
      reasons:no?why.map(r=>({label:r,on:s.text===back(r),go:()=>c.keep({text:back(r),ai:true,original:undefined})})):undefined,
      figure:<Fig><ul className="tk-bill">{rows.map((r,i)=><li key={i}><span>{r.label}</span><span>{figure(r.amount!)}</span></li>)}<li><span>{tr('Total')}</span><Amount n={spec.amount!} unit={spec.unit}/></li></ul></Fig>}
  },
  form(c){
    const {spec,s,v}=c,rows=spec.rows!,values={...v.values},value=(r:Row,i:number)=>values[i]??(r.options?r.options[r.options.length===2?0:Math.floor((r.options.length-1)/2)]:r.value||'')
    const text=(vals:Record<number,string>)=>{
      const parts=rows.map((r,i)=>{const now=vals[i]??value(r,i);return now&&(r.options||r.note?phraseOf(r,now):tr('{0}: {1}',r.label,now))}).filter(Boolean)
      return fill(spec.template,parts.join(language()==='en'?', ':'，'))
    }
    const put=(i:number,next:string,still?:boolean)=>{const all={...values,[i]:next};c.keep({v:{...v,values:all},...(s.phase==='write'&&s.ai?{text:text(all),original:undefined}:{})},still)}
    const empty=rows.some((r,i)=>!value(r,i))
    return {lone:true,answers:[{key:'ok',label:tr('Reply'),text:text(values),off:empty}],how:rows.length?shortSummary(rows[0],value(rows[0],0)):undefined,
      figure:<Fig><div className="tk-form">{rows.map((r,i)=>{
        const now=value(r,i),n=Number(now)
        return <div key={i}><span>{r.label}</span>{r.options?.length===2?<Switch on={now===r.options[1]} label={r.label} onFlip={()=>put(i,now===r.options![1]?r.options![0]:r.options![1])}/>:
          r.options?<Seg label={r.label} value={now} onPick={k=>put(i,k)} options={r.options.map(o=>({key:o,label:optionLabel(o)}))}/>:
          r.value&&Number.isInteger(n)?<span className="tk-count"><button type="button" aria-label={tr('One less')} disabled={n<2} onClick={()=>put(i,String(n-1))}><Icon name="Minus" size={14}/></button><span>{n}</span>
            <button type="button" aria-label={tr('One more')} onClick={()=>put(i,String(n+1))}><Icon name="Plus" size={14}/></button></span>:
          <label className="tk-field"><input type="text" value={now} placeholder={r.value||''} maxLength={140} onChange={e=>put(i,e.target.value,true)} aria-label={r.label}/></label>}</div>
      })}</div></Fig>}
  },
  seats(c){
    const {spec,s}=c,need=Math.max(1,Math.min(6,spec.amount||1)),rows=spec.rows!.map(r=>({name:r.label,seats:seatRow(r)}))
    const mine=s.phase==='write'&&s.pick!=='any'?s.pick.split(' '):[]
    // Seats next to each other that include the one that was clicked.
    const group=(row:typeof rows[number],n:number)=>{
      const free=(k:number)=>row.seats.some(x=>x.n===k&&!x.taken)
      for(let shift=0;shift<need;shift++){
        const list=Array.from({length:need},(_,i)=>n-shift+i)
        if(list.every(free))return list.map(k=>row.name+k)
      }
    }
    const joined=(ids:string[])=>ids.length===2?tr('{0} and {1}',ids[0],ids[1]):listed(ids)
    return {soft:true,lone:true,how:mine.length?listed(mine):c.spec.answers?.[0]?.label||tr('Any'),
      answers:[answer(c,0,'any',tr('Any'),tr('Any seats next to each other are fine. Thanks!'))],
      figure:<Fig><div className="tk-seats"><Stage/>{rows.map(row=><div key={row.name}><small>{row.name}</small>{row.seats.map(({n,taken})=>{
        const id=row.name+n,on=mine.includes(id),list=taken?undefined:group(row,n)
        return <button key={n} className={clsx('tk-seat',on&&'is-on')} type="button" disabled={!list} aria-pressed={on} aria-label={taken?tr('{0} is taken',id):list?id:tr('{0} has no free seat next to it',id)}
          onClick={()=>list&&c.write(list.join(' '),fill(spec.template,joined(list)))}>{on?<span className={clsx('tk-av is-18',mine[0]===id&&'is-me')} data-sit="">{mine[0]===id?'A':tr('F')}</span>:n}</button>
      })}</div>)}</div></Fig>}
  },
  choose(c){
    const {spec,s}=c,rows=spec.rows!,on=(label:string)=>s.phase==='write'&&s.pick===label
    const name=(label:string)=>language()==='en'||!spec.unit?label:label+' '+spec.unit
    return {soft:true,lone:true,how:s.pick==='again'?c.spec.answers?.[0]?.label||tr('Rework'):name(s.pick),
      answers:[answer(c,0,'again',tr('Rework'),tr('None of these is quite there yet. Could you try another version?'))],
      figure:<Fig><div className="tk-pics" role="group" aria-label={tr('{0} options',rows.length)}>{rows.map((r,i)=><button key={i} className="tk-pic" type="button" aria-pressed={on(r.label)}
        aria-label={r.note?tr('Pick {0}, {1}',r.label,r.note):tr('Pick {0}',r.label)} onClick={()=>c.write(r.label,fill(spec.template||tr('Let’s go with {choice}. Thanks!'),r.label))}><Picture letter={c.l} index={i} name={r.label}/><b>{r.label}</b></button>)}</div></Fig>}
  },
  files(c){
    const {spec,v,s}=c,rows=spec.rows!,got=v.files||[],n=rows.filter((_,i)=>got[i]).length,size=got.reduce((sum,f)=>sum+(f?.bytes.byteLength||0),0)
    return {lone:true,hint:n===rows.length?tr('All there'):tr('{0} to go',rows.length-n),how:tr('{0} documents',rows.length),
      clips:s.phase==='write'&&n?tr('{0} attachments, {1}',n,fileSize(size)):undefined,
      answers:[{...answer(c,0,'ok',tr('Reply'),tr('Hello, all {0} documents are attached. Thank you.',rows.length)),off:n<rows.length}],
      figure:<Fig><div className="tk-files">{rows.map((r,i)=>{
        const f=got[i],kind=f?.name.split('.').at(-1)?.toUpperCase()
        return <button key={i} className="tk-file" type="button" aria-pressed={!!f} aria-label={f?tr('Replace {0}',r.label):tr('Add {0}',r.label)} onClick={()=>c.addFile(i)}>
          <Icon name={f?'DocumentText':'Plus'} size={20}/><span>{r.label}</span><small>{f?`${kind} ${fileSize(f.bytes.byteLength)}`:r.note||''}</small>{f&&<Mark ok/>}</button>
      })}</div></Fig>}
  },
  quote(c){
    const {spec,s,v}=c,rows=spec.rows!.filter(r=>r.amount!==undefined).slice(0,4),base=spec.amount||100
    const step=base>=1000?50:base>=200?10:base>=40?5:1,low=Math.max(step,Math.round(base/4/step)*step),high=Math.round(base*1.5/step)*step
    const n=v.n??base,unit=spec.unit||'',currency=spec.note||tr('yuan')
    const cost=(r:Row,k:number)=>r.amount!*k+(Number(r.value)||0),best=Math.min(...rows.map(r=>cost(r,n))),top=Math.max(...rows.map(r=>cost(r,high)))
    const sentence=(r:Row,k:number)=>fill(spec.template,tr('{0} {1}, {2}, {3} in total',k,unit,r.label,money(cost(r,k),currency)))
    return {soft:true,answers:rows.slice(0,3).map(r=>({key:r.label,label:r.label,text:sentence(r,n)})),how:s.pick+' '+n+' '+unit,
      figure:<Fig style={{gap:10}}><div className="tk-scale"><input className="tk-range" type="range" min={low} max={high} step={step} value={n} style={{'--v':(n-low)/(high-low)*100+'%'} as CSSProperties} aria-label={tr('How many')}
        onChange={e=>{const k=+e.target.value,r=rows.find(x=>x.label===s.pick);c.keep({v:{...v,n:k},...(s.phase==='write'&&s.ai&&r?{text:sentence(r,k),original:undefined}:{})},true)}}/><Amount n={n} unit={unit}/></div>
        <ul className="tk-bars">{rows.map(r=>{
          const sum=cost(r,n),next=Math.min(...rows.filter(x=>x!==r).map(x=>cost(x,n)))
          return <li key={r.label} className={sum===best&&sum<next?'is-best':undefined}><span>{r.label}</span><span><i style={{width:Math.round(sum/top*100)+'%'}}/><b>{money(sum,currency)}</b><em>{sum<next?tr('saves {0}',money(next-sum,currency)):''}</em></span></li>
        })}</ul></Fig>}
  },
  report(c){
    const {spec,s,v}=c,rows=(spec.rows||[]).filter(r=>r.options).slice(0,3),n=v.n??spec.amount??50
    const value=(r:Row,i:number)=>v.values?.[i]??r.options![Math.floor((r.options!.length-1)/2)]
    const text=(k:number,vals:Record<number,string>)=>fill(spec.template||tr('{choice}.'),[k+'%',...rows.map((r,i)=>phraseOf(r,vals[i]??value(r,i)))].join(language()==='en'?', ':'，'))
    const put=(k:number,vals:Record<number,string>,still?:boolean)=>c.keep({v:{...v,n:k,values:vals},...(s.phase==='write'&&s.ai?{text:text(k,vals),original:undefined}:{})},still)
    return {lone:true,answers:[{key:'ok',label:tr('Reply'),text:text(n,v.values||{})}],how:n+'%',
      figure:<Fig><div className="tk-scale"><input className="tk-range" type="range" min={0} max={100} step={5} value={n} style={{'--v':n+'%'} as CSSProperties} aria-label={tr('How far along')} onChange={e=>put(+e.target.value,v.values||{},true)}/><Amount n={n} unit="%"/></div>
        <div className="tk-form" style={{marginTop:2}}>{rows.map((r,i)=><div key={i}><span>{r.label}</span><Seg label={r.label} value={value(r,i)} onPick={k=>put(n,{...v.values,[i]:k})} options={r.options!.map(o=>({key:o,label:optionLabel(o)}))}/></div>)}</div></Fig>}
  },
  order(c){
    const {spec,s,v}=c,rows=spec.rows!,order=v.order??rows.map((_,i)=>i)
    const text=(list:number[])=>fill(spec.template,list.map(i=>rows[i].label+(language()==='en'&&rows[i].note?' ':'')+(rows[i].note||'')).join(language()==='en'?', ':'，'))
    const move=(i:number,d:number)=>{const next=[...order];[next[i],next[i+d]]=[next[i+d],next[i]];c.keep({v:{...v,order:next},...(s.phase==='write'&&s.ai?{text:text(next),original:undefined}:{})})}
    return {lone:true,answers:[{key:'ok',label:tr('Reply'),text:text(order)}],how:tr('{0} first',rows[order[0]].label),
      figure:<Fig><ol className="tk-sort">{order.map((k,i)=><li key={k} data-f={`act-${c.task.id}-${k}`}><Mark off>{i+1}</Mark><b>{rows[k].label}</b><span>{rows[k].note}</span>
        <Ib icon="ChevronUp" label={tr('Move {0} up',rows[k].label)} tip={false} disabled={i===0} onClick={()=>move(i,-1)}/><Ib icon="ChevronDown" label={tr('Move {0} down',rows[k].label)} tip={false} disabled={i===order.length-1} onClick={()=>move(i,1)} style={{marginLeft:-8}}/></li>)}</ol></Fig>}
  },
  note(c){
    const {spec,l}=c,list=(spec.answers||[]).filter(a=>a.text)
    const replies:Action[]=list.length>1?list.map((a,i)=>({key:'a'+i,label:a.label||tr('Reply {0}',i+1),text:a.text,original:a.original})):
      [{key:'reply',label:list[0]?.label||tr('Reply'),text:list[0]?.text||tr('Hello, I got your message.'),original:list[0]?.original}]
    const at=replies.findIndex(a=>a.key===c.s.pick)
    return {soft:true,lone:list.length<2,answers:[...replies,...(spec.link?[c.site(tr('Open'),tr('All set'),tr('All set'))]:[]),c.bell()].slice(0,4),how:list.length>1&&at>=0?replies[at].label:tr('replied'),
      figure:<Fig><p className="tk-quote">{spec.note||gistOf(l)}</p></Fig>}
  },
  code(c){
    const {l,now,spec}=c,digits=spec.ref||l.code||'',left=l.expires?Math.max(0,Math.floor((l.expires-now)/1000)):undefined,dead=left===0
    const full=l.expires?Math.max(60,(l.expires-l.time)/1000):600,calm=left!==undefined&&!!slowClock(c.box.letters)
    return {when:dead?tr('expired'):calm?tr('good for {0} minutes',Math.round((l.expires!-l.time)/60_000)):undefined,soft:dead,answers:dead?(spec.link||l.link?[c.site(tr('Send again'),tr('Got it'))]:[]):[c.copy('code',tr('Copy'),digits)],
      figure:<Fig><div className={clsx('tk-flaps',dead?'is-dead':(left===undefined||calm)&&'is-calm')}><div role="img" aria-label={digits}>{[...digits].map((d,i)=><span key={i}>{d}</span>)}</div>
        {left!==undefined&&<span className="tk-ring-clock" style={{'--p':(left/full).toFixed(3)} as CSSProperties} role="timer" aria-label={tr('{0} left',timer(left))}><svg viewBox="0 0 42 42" aria-hidden="true"><circle cx="21" cy="21" r="19"/><circle cx="21" cy="21" r="19" pathLength="1"/></svg><b>{timer(left)}</b></span>}</div></Fig>}
  },
  parcel(c){
    const {spec,now}=c,code=spec.ref||'',due=momentOf(spec.due),left=due!==undefined&&hasClock(spec.due)?due-now:undefined
    return {answers:[c.copy('code',tr('Copy'),code),{label:tr('Picked up'),go:()=>c.finish(tr('picked up'))}],
      figure:<Fig><div className="tk-side-by"><Shop/><div><p className="tk-big">{code}</p>{due!==undefined&&<p className="tk-sub">{left===undefined?tr('by {0}',inText(dayWord(due,now))):left>0&&isToday(due,now)?tr('Closes at {0}, {1} left',clockOf(due),span(left)):tr('until {0}',inText(moment(due,now)))}</p>}</div></div></Fig>}
  },
  flight(c){
    const [a,b,...rest]=c.spec.rows!,from=day(a)!,to=day(b)!
    return {answers:[c.site(tr('Check in'),tr('All set'),tr('checked in')),c.calendar()],
      figure:<Fig><div className="tk-line"><div><p className="tk-n-met">{clockOf(from,true)}</p><p className="tk-sub">{a.label} {a.value}</p></div><Route/><div style={{textAlign:'right'}}><p className="tk-n-met">{clockOf(to,true)}</p><p className="tk-sub">{b.label} {b.value}</p></div></div>
        {rest.length>0&&<dl className="tk-cells" style={{marginTop:12}}>{cells(rest.slice(0,4),c.now)}</dl>}</Fig>}
  },
  ticket(c){
    const {spec,v,l}=c,rows=spec.rows||[],real=!!l.pictures?.length||l.bodyHtml!==undefined&&!(l.bodyHtml instanceof Blob)&&!!l.bodyHtml?.images
    const code=spec.ref?<><span className="tk-ref">{spec.ref}</span></>:null
    return {answers:[{label:v.zoom?tr('Fold'):tr('Show it'),icon:v.zoom?'ArrowsPointingIn':'ArrowsPointingOut',go:()=>c.set({zoom:!v.zoom})},c.calendar()],
      figure:<Fig>{v.zoom?<div className="tk-scan">{c.l.company&&!real?<Barcode/>:<Picture letter={l} index={0} name={spec.ref||''}/>}<span>{spec.ref}</span></div>:
        <div className="tk-ticket"><dl className="tk-kv">{cells(rows,c.now)}</dl><span>{c.l.company&&!real?<Barcode/>:code}</span></div>}</Fig>}
  },
  stay(c){
    const {spec,now}=c,from=momentOf(spec.start)!,to=momentOf(spec.end)!,nights=Math.min(7,Math.max(1,daysUntil(calendarDay(to),from)))
    const at=(t:number,clock:string|undefined,words:'in'|'out')=>{const d=dayNumber(t);return hasClock(clock)?words==='in'?tr('{0}, after {1}',d,clockOf(t)):tr('{0}, before {1}',d,clockOf(t)):dateOf(t,now)}
    return {answers:[spec.place?c.copy('place',tr('Address'),spec.place):c.site(tr('Booking'),tr('All set')),c.calendar()],
      figure:<Fig style={{gap:10}}><ul className="tk-nights">{Array.from({length:nights},(_,i)=><li key={i}><MoonMark/><span>{dayNumber(calendarDay(from,i))}</span></li>)}</ul>
        <dl className="tk-cells"><div><dt>{tr('Check-in')}</dt><dd>{at(from,spec.start,'in')}</dd></div><div><dt>{tr('Check-out')}</dt><dd>{at(to,spec.end,'out')}</dd></div></dl></Fig>}
  },
  fetch(c){
    const {spec,now}=c,due=momentOf(spec.due),n=due===undefined?undefined:Math.max(0,daysUntil(due,now))
    return {answers:[c.site(tr('Download'),tr('Saved'),tr('saved')),c.bell()],
      figure:<Fig><div className="tk-side-by"><Album/><div>{spec.amount&&<p className="tk-amt">{figure(spec.amount)}<span className="tk-unit">{spec.unit}{spec.note?tr(', {0}',spec.note):''}</span></p>}{due!==undefined&&<p className="tk-sub">{tr('Deleted after {0}, {1} days left',dateOf(due,now),n!)}</p>}</div></div></Fig>}
  },
  bill(c){
    const {spec}=c,rows=(spec.rows||[]).filter(r=>r.amount!==undefined)
    return {answers:[c.site(tr('Pay'),tr('Paid'),tr('paid')),c.bell()],
      figure:<Fig><div className="tk-side-by"><BankCard failed={/失败|未|没|failed|declined|couldn|使えません|できません/i.test(spec.note||'')}/><div><p><Amount n={spec.amount!} unit={spec.unit}/></p><p className="tk-sub">{spec.note||(rows.length?listed(rows.map(r=>r.label)):'')}</p></div></div></Fig>}
  },
  sign(c){
    const {spec,now}=c,other=spec.rows?.[0],t=day(other)
    return {answers:[c.site(tr('Sign'),tr('Signed'),tr('signed')),c.bell()],
      figure:<Fig><div className="tk-pair"><div className="tk-stepper">{other?.state==='done'||!other?<Mark ok/>:<Mark off>1</Mark>}<b>{other?.label||c.l.from}</b><small>{t!==undefined?tr('signed {0}',dateOf(t,now)):tr('signed')}</small></div><Signed/>
        <div className="tk-stepper"><Mark>2</Mark><b>{tr('You')}</b><small>{spec.amount?tr('to sign, {0} pages',spec.amount):tr('to sign')}</small></div></div></Fig>}
  },
  login(c){
    const {spec,v,now}=c,rows=(spec.rows||[]).slice(0,4),todo=[tr('Change the password'),tr('Sign out other devices'),tr('Turn on two-step sign-in')].map(label=>({label}))
    return {answers:v.alarm?[c.site(tr('Change it'),tr('Changed'),tr('password changed')),{label:tr('Back'),go:()=>c.set({alarm:false})}]:
        [{label:tr('It was me'),go:()=>c.finish(tr('it was me'))},{label:tr('Not me'),bad:true,go:()=>c.set({alarm:true})}],
      figure:v.alarm?<Fig><Todo rows={todo} ticks={v.ticks} flip={i=>c.set({ticks:flipAt(v.ticks,i,3)})}/></Fig>:
        <Fig><div className="tk-side-by"><Laptop/><dl className="tk-kv">{cells(rows,now)}</dl></div></Fig>}
  },
  renew(c){
    const {spec,now}=c,was=spec.was!,next=spec.amount!,year=spec.every==='year',more=Math.round((next-was)*(year?1:12)*100)/100,due=momentOf(spec.due),{low,more:extra}=coinStacks(was,next)
    return {soft:true,answers:[{label:tr('Keep'),go:()=>c.finish(tr('kept'),'Kept')},c.site(tr('Cancel'),tr('Cancelled'),tr('cancelled'))],
      figure:<Fig><div className="tk-price"><div><Coins n={low}/><p><small>{year?tr('Now, yearly'):tr('Now, monthly')}</small><Amount n={was} unit={spec.unit} className="tk-dim"/></p></div>
        <div><Coins n={low} more={extra}/><p><small>{due===undefined?tr('later'):tr('from {0}',dateOf(due,now))}</small><Amount n={next} unit={spec.unit} className="tk-up"/></p></div>
        <div><p><small>{tr('More per year')}</small><Amount n={'+'+figure(more)} unit={spec.unit} className="tk-up"/></p></div></div></Fig>}
  },
  exam(c){
    const {spec,v,now}=c,due=momentOf(spec.due),evenings=[0,1,2].map(i=>{const d=new Date(calendarDay(now,i));d.setHours(20);return +d}).filter(t=>t>now&&(due===undefined||t<due))
    const name=(t:number)=>isToday(t,now)?tr('Tonight'):tr('{0} evening',dayWord(t,now)),chosen=v.evening??evenings[0]
    const length=spec.rows?.find(r=>/时长|時間|length|duration|time/i.test(r.label))?.value||''
    return {answers:v.plan?[{label:tr('Set'),off:chosen===undefined,go:()=>chosen!==undefined&&c.planAt(chosen)},{label:tr('Back'),go:()=>c.set({plan:false})}]:
        [{...c.site(tr('Start'),tr('Finished'),tr('finished the test')),icon:undefined,sure:{text:length?tr('Once started it runs for {0}',length):tr('Once started it cannot be paused'),ok:tr('Start')}},...(evenings.length?[{label:tr('Plan'),icon:'CalendarDays' as const,go:()=>c.set({plan:true})}]:[])],
      figure:<Fig><div className="tk-side-by"><Dial/><dl className="tk-kv">{cells((spec.rows||[]).slice(0,4),now)}</dl></div>
        {v.plan&&<Seg label={tr('Which day')} full style={{marginTop:14}} value={chosen} onPick={t=>c.set({evening:t})} options={evenings.map(t=>({key:t,label:name(t)}))}/>}</Fig>}
  },
  offer(c){
    const {spec}=c
    return {answers:[{label:tr('Apply'),sure:{text:tr('Apply with{0}?',spaced(spec.ref||c.l.to||c.l.remote?.recipients?.[0]||tr('this address'))),ok:tr('Apply')},go:c.apply},{label:tr('Skip'),go:()=>c.finish(tr('skipped'),'Skipped')}],
      figure:<Fig style={{gap:10}}><p className="tk-line">{spec.amount&&<Amount n={spec.amount} unit={spec.unit}/>}{spec.note&&<span className="tk-sub" style={{marginLeft:'auto'}}>{spec.note}</span>}</p><div className="tk-fuel" role="img" aria-label={tr('Five equal parts')}><i/><i/><i/><i/><i/></div></Fig>}
  },
  backup(c){
    const {spec,v}=c,rows=spec.rows!,all=rows.every((_,i)=>v.ticks?.[i]),link=!!spec.link
    return {answers:all?[{label:tr('All done'),go:()=>c.finish(tr('all done'))}]:[...(link?[c.site(tr('Open'),tr('All set'),undefined,{ticks:flipAt([false,...(v.ticks||[]).slice(1)],0,rows.length)})]:[]),c.bell()],
      figure:<Fig><Todo rows={rows.map(r=>({label:r.label,note:r.value||r.note}))} ticks={v.ticks} flip={i=>c.set({ticks:flipAt(v.ticks,i,rows.length)})}/></Fig>}
  },
  news(c){
    const read=openedOf(c.l,c.box),n=read.filter(Boolean).length,words=tr('Opened {0} of the last {1} issues',n,read.length)
    return {soft:true,answers:[{label:tr('Keep'),go:()=>c.finish(tr('kept'),'Kept')},{label:tr('Put away'),go:c.route},{label:tr('Unsubscribe'),bad:true,sure:{text:tr('You won’t get new issues'),ok:tr('Unsubscribe'),bad:true},go:c.unsubscribe}],
      figure:!!read.length&&<Fig style={{gap:8}}><ul className="tk-issues" role="img" aria-label={words}>{read.map((r,i)=><li key={i} className={r?'is-on':undefined}><Icon name={r?'EnvelopeOpen':'Envelope'}/></li>)}</ul><p className="tk-sub">{words}</p></Fig>}
  },
  dates(c){
    const {spec,v,now}=c,rows=spec.rows!.filter(r=>day(r)!==undefined).slice(0,6)
    return {answers:[rows.length>1?{label:tr('Add all'),icon:'CalendarDays',go:c.saveDays}:c.calendar()],
      figure:<Fig><ul className="tk-dates">{rows.map((r,i)=>{
        const t=day(r)!,on=!!v.saved?.[i]
        return <li key={i}><span className="tk-leaf"><b>{leaf(t).n}</b><small>{leaf(t).week}</small></span><p>{r.label}<span>{r.note||(hasClock(r.at)?clockOf(t):dateOf(t,now))}</span></p>
          <Ib icon={on?'Check':'CalendarDays'} className={on?'is-on':undefined} label={on?tr('Added: {0}',r.label):tr('Add to calendar: {0}',r.label)} tip={false} aria-pressed={on} onClick={()=>c.saveDay(i)}/></li>
      })}</ul></Fig>}
  },
  track(c){
    return {soft:true,answers:[...(c.spec.ref?[c.copy('ref',tr('Number'),c.spec.ref)]:[]),...(c.spec.link?[c.site(tr('Follow'),tr('Seen'))]:[]),...(!c.spec.ref&&!c.spec.link?[{label:tr('Arrived'),go:()=>c.finish(tr('arrived'))}]:[])],
      figure:<Fig>{steps(c.spec.rows!,c.now,'Truck')}</Fig>}
  },
  refund(c){
    const {spec,now}=c
    return {soft:true,lone:true,how:tr('asked when it arrives'),answers:[{label:tr('Arrived'),go:()=>c.finish(tr('money is back'))},answer(c,0,'ask',tr('Ask'),tr('Hello, could you tell me when the refund of {0} will arrive? Thank you.',money(spec.amount!,spec.unit)))],
      figure:<Fig><p className="tk-amt" style={{marginBottom:4}}>{/^[¥￥$€£]$/.test(spec.unit||'')?spec.unit:''}{figure(spec.amount!)}<span className="tk-unit">{/^[¥￥$€£]$/.test(spec.unit||'')?'':spec.unit}{spec.note?tr(', {0}',spec.note):''}</span></p>{spec.rows&&spec.rows.length>1&&steps(spec.rows,now,'CheckBadge')}</Fig>}
  },
  stages(c){
    const {spec,now}=c,icon=(r:Row):IconName=>r.state==='done'?'Check':r.state==='now'?'Flag':'EllipsisHorizontal'
    return {soft:true,lone:true,how:tr('asked how it is going'),answers:[c.calendar(),answer(c,0,'ask',tr('Ask'),tr('Hello, could you tell me how my application is going? Thank you.'))],
      figure:<Fig><ol className="tk-stairs">{spec.rows!.map((r,i)=><li key={i} className={r.state==='now'?'is-now':r.state==='next'?'is-off':undefined} style={{'--n':i+1} as CSSProperties}><i><Icon name={icon(r)} size={r.state==='now'?undefined:14}/></i><b>{r.label}</b><small>{small(r,now)}</small></li>)}</ol></Fig>}
  },
  place(c){
    const {spec,v}=c,rows=spec.rows||[]
    return {answers:[...(spec.ref?[c.copy('ref',tr('Reference'),spec.ref)]:[c.copy('place',tr('Address'),spec.place!)]),c.bell()],
      figure:<Fig style={{gap:12}}><MapStrip place={shortName(c.l.from)} before={spec.before!} after={spec.place!}/>{rows.length>0&&<Todo rows={rows.map(r=>({label:r.label,note:r.value||r.note}))} ticks={v.ticks} flip={i=>c.set({ticks:flipAt(v.ticks,i,rows.length)})}/>}</Fig>}
  },
  waiting(c){
    const {task,spec,l,now,box}=c,got=task.reply
    const mine=got?box.letters.find(x=>x.followUp?.replyId===got.id):l,asked=spec.note||mine&&(mine.plan?.spec?.note||gistOf(mine))||'',name=shortName(got?.from||l.toName||l.to?.split('@')[0]||'')
    return {soft:true,lone:true,how:got?tr('replied'):tr('asked again'),
      answers:got?[{key:'ask',label:tr('Reply'),text:tr('Thanks, that works. I’ll get back to you today.')}]:[answer(c,0,'ask',tr('Ask again'),tr('Hi {0}, did you get a chance to look at “{1}”?',name,l.subject)),{label:tr('Stop waiting'),go:()=>c.finish(tr('stopped waiting'))}],
      figure:<Fig>{got?<div className="tk-talk"><div className="tk-turn is-mine"><p>{asked}</p></div><div className="tk-turn"><p>{gistOf(got)}</p></div></div>:
        <div className="tk-asked"><p>{asked}</p><div><span className="tk-typing" aria-hidden="true"><i/><i/><i/></span><span>{daysSince(l.time,now)?tr('Sent {0}, no reply yet',dateOf(l.time,now)):tr('Sent today, no reply yet')}</span></div></div>}</Fig>}
  },
}
export const bodyOf=(c:Ctx):Body=>bodies[c.task.kind](c)

const shortSummary=(r:Row,value:string)=>r.options?optionLabel(value):r.note?.includes('{n}')?r.note.replace('{n}',value).split(/[，,]/)[0]:value
export const timer=(seconds:number)=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
export function fileSize(bytes:number){
  return bytes>=1000*1024**2?(bytes/1024**3).toFixed(1).replace(/\.0$/,'')+' GB':bytes>=1024**2?(bytes/1024**2).toFixed(1).replace(/\.0$/,'')+' MB':Math.max(1,Math.round(bytes/1024))+' KB'
}
/** The first sentence worth showing: no greeting, no signature. */
export function gistOf(l:Letter){
  if(l.summary&&l.folder!=='sent')return l.summary
  const text=l.authored?.text??l.text
  const lines=text.split('\n').map(s=>s.trim()).filter(Boolean)
  const body=lines.find((s,i)=>!(i===0&&lines.length>1&&s.length<24&&/[,，:：、!！。]$|さん$|様$/.test(s)))||l.subject
  return body.length>160?body.slice(0,159)+'…':body
}
/** Which of the last eight issues were opened. */
export function openedOf(l:Letter,box:Inbox):boolean[]{
  if(l.past)return l.past.opened
  const key=sourceKey(l)
  return box.letters.filter(x=>x.kind==='newsletter'&&sourceKey(x)===key).sort((a,b)=>b.time-a.time).slice(0,8).map(x=>!!x.read&&!x.finished||x.result==='Done').reverse()
}
export {spacedEnd}
