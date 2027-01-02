import {useEffect,useMemo,useRef} from 'react'
import {tr,type Message} from '../i18n.ts'
import {inbox,useInbox} from '../store.ts'
import {useView,view,type MenuItem,type Only,type Place} from '../view.ts'
import {showMode} from '../nav.ts'
import {counts,groupsOf,isTopicId,matterById,type Group} from '../lists.ts'
import {capped,placeLooks} from '../shell/Side.tsx'
import {SideButton} from '../shell/phone.tsx'
import {Icon,type IconName} from '../design/icons.tsx'
import {Btn,Count,Ib,Seg,Spin} from '../ui/parts.tsx'
import {Guard} from '../ui/Guard.tsx'
import {openMenu} from '../menus.ts'
import {useMailboxes} from '../mailboxes.ts'
import {readAll} from '../done.ts'
import {change,useStage} from '../stage.ts'
import {refreshMail,useMail} from '../sync.ts'
import {toast} from '../toast.ts'
import {emptyTrash} from '../trash.ts'
import {useOlder} from '../older.ts'
import {useEarlier,useSentMail} from '../sentMail.ts'
import {ahead,clockOf} from '../when.ts'
import type {InboxMode} from '../inboxMode.ts'
import {MatterRow,Row} from './Row.tsx'

// Every place that is a list of lines.
const empty:Record<Exclude<Place,'today'|'papers'>,[Message,Message]>={
  inbox:['The inbox is empty','New mail shows up here first.'],later:['Nothing is put off','Press H while reading. It comes back by itself.'],
  star:['No starred mail yet','Press S while reading and find it here later.'],sent:['Nothing sent yet','Press C to write one.'],
  drafts:['No half-written mail','Close the writing panel and it is saved here.'],done:['Nothing finished yet','What you answered, paid or ticked off is kept here.'],
  trash:['The trash is empty','Deleted mail stays here for 30 days.'],
}
const emptyModes:Partial<Record<InboxMode,[Message,Message]>>={topics:['No topics yet','Several emails about the same thing end up together by themselves.'],people:['No conversations yet','Everyone you write with is listed here.']}
const filters:[Only|undefined,Message,IconName][]=[[undefined,'Everything','Bars3BottomLeft'],['unread','Unread','Envelope'],['task','With something to do','CheckCircle'],['file','With attachments','PaperClip']]
export function List(){
  const s=useView(),box=useInbox(),{place,mode,only,mailbox,now,limit}=s as typeof s&{place:Exclude<Place,'today'|'papers'>}
  const groups=useMemo(()=>groupsOf({box,now,view:s}),[box,now,place,mode,only,mailbox]),total=groups.reduce((n,g)=>n+g.ids.length,0)
  const fresh=counts(box,now).inbox,sync=useMail(x=>Object.values(x.status).some(v=>v.busy)),phone=useStage(x=>x.width==='phone')
  const mail=place==='inbox'&&mode==='list'
  const say=place==='inbox'?sync?tr('Receiving'):(only||mailbox)&&mode==='list'?tr('{0} emails',total):mode==='topics'?tr('{0} topics',total):mode==='people'?tr('{0} conversations',total):fresh?tr('{0} unread',capped(fresh)):tr('All read'):
    place==='later'?tr('Comes back to Today by itself'):place==='done'?tr('Comes back to the inbox when they write again'):place==='trash'?tr('Kept for 30 days'):total?tr('{0} emails',total):''
  const cut=mail&&(only||mailbox),before=useOlder(),sentBefore=useEarlier(true)
  useSentMail(place==='sent'||place==='inbox'&&mode!=='list',place==='inbox')
  const [title,how]=cut?[only==='unread'?tr('All read'):only==='task'?tr('Nothing to do'):only==='file'?tr('No mail with attachments'):tr('This mailbox is empty'),tr('Pick another mailbox, or look at everything.')]:
    (place==='inbox'&&emptyModes[mode]||empty[place]).map(k=>tr(k))
  // Long lists grow as the end comes near.
  let left=limit
  const shown=groups.map(g=>{const ids=g.ids.slice(0,Math.max(0,left));left-=g.ids.length;return {...g,ids,all:g.ids.length}}).filter(g=>g.ids.length)
  const more=total>limit,end=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(!more||!end.current)return
    const observer=new IntersectionObserver(([x])=>{if(x.isIntersecting)view({limit:limit+80})},{rootMargin:'600px'})
    observer.observe(end.current)
    return ()=>observer.disconnect()
  },[more,limit])
  return <main className="tk-view" aria-label={tr(placeLooks[place].name)}><header className="tk-head"><SideButton/><h1>{tr(placeLooks[place].name)}</h1><p>{say}</p>
    <div className="tk-end">{mail&&!phone&&<MailTools/>}
      {place==='inbox'&&<Seg<InboxMode> label={tr('How to sort')} value={mode} onPick={showMode} options={[{key:'list',label:tr('Mail')},{key:'topics',label:tr('Topics')},{key:'people',label:tr('Conversations')}]}/>}
      {place==='trash'&&total>0&&<Btn onClick={()=>emptyTrash()}>{tr('Empty')}</Btn>}</div></header>
    <Guard name="page"><div className="tk-scroll" data-scroll=""><div className={'tk-wide'+(s.picked.length?' is-picking':'')} data-pane="">
      {shown.map(g=><Lines key={g.key} group={g} all={g.all}/>)}{more&&<div ref={end} style={{height:1}}/>}
      {(mail&&!only||place==='sent')&&total>0&&!more&&<Older older={place==='sent'?sentBefore:before}/>}</div>
      {!total&&<div className="tk-empty" style={{height:'70%'}}><span className="tk-doc" style={{width:48,height:48,borderRadius:16}}><Icon name={placeLooks[place].icon} size={22} lit/></span><div><b>{title}</b><p>{how}</p></div>
        {cut&&<Btn onClick={()=>change(()=>view({only:undefined,mailbox:undefined}),'rows')}>{tr('See everything')}</Btn>}</div>}</div></Guard></main>
}
function Lines({group,all}:{group:Group,all:number}){
  const box=useInbox()
  return <>{group.name&&<div className="tk-group" data-f={'row-g-'+group.key}>{group.name}<Count n={all}/></div>}
    {group.ids.map(id=>{const matter=isTopicId(id)?matterById(box,id):undefined;return matter?<MatterRow key={id} matter={matter}/>:<Row key={id} id={id}/>})}</>
}
function MailTools(){
  const {only,mailbox,menu,now}=useView(),boxes=useMailboxes(),status=useMail(s=>s.status),box=useInbox()
  const busy=Object.values(status).some(s=>s.busy),at=Math.max(0,...Object.values(status).map(s=>s.at||0))
  const name=[boxes.find(m=>m.id===mailbox)?.label,only&&tr(filters.find(f=>f[0]===only)![1])].filter(Boolean).join(tr(', '))
  const put=(patch:{only?:Only,mailbox?:string})=>change(()=>view({...patch,picked:[],menu:undefined}),'rows')
  const receive=()=>{
    if(busy)return
    const before=new Set(box.letters.map(l=>l.id))
    void refreshMail().then(()=>{
      const fresh=boxes.length?latest(before):0
      toast(fresh?tr('{0} new emails',fresh):tr('All received, nothing new'),{icon:'Inbox'})
    })
  }
  const items=():MenuItem[]=>[{head:tr('Mailbox')},{label:tr('All mailboxes'),icon:'Inbox',on:!mailbox,go:()=>put({mailbox:undefined})},...boxes.map((m):MenuItem=>({label:m.label,icon:'Envelope',on:mailbox===m.id,go:()=>put({mailbox:m.id})})),{rule:true},
    {head:tr('Show only')},...filters.map(([key,label,icon]):MenuItem=>({label:tr(label),icon,on:only===key,go:()=>put({only:key})})),{rule:true},
    {label:tr('Mark all as read'),icon:'EnvelopeOpen',go:()=>readAll(box.letters.filter(l=>l.folder==='inbox'&&!l.read&&l.kind!=='newsletter').map(l=>l.id))}]
  return <><Ib icon="ArrowPath" className={busy?'is-turning':undefined} label={tr('Receive')} tip={busy?tr('Receiving'):at?tr('Receive, last time {0}',now-at<90_000?tr('just now'):ahead(clockOf(at))):tr('Receive')} onClick={receive}/>
    <Btn tone={name?'on':'quiet'} aria-expanded={menu?.name===tr('Which mail')} onClick={e=>openMenu(e.currentTarget,items(),{width:184,name:tr('Which mail')})} after={<Icon name="ChevronDown" size={14}/>}>{name||tr('All mailboxes')}</Btn>
    {name&&<Ib icon="XMark" label={tr('See everything')} style={{marginLeft:-6}} onClick={()=>put({only:undefined,mailbox:undefined})}/>}</>
}
const latest=(before:Set<string>)=>inbox().letters.filter(l=>l.folder==='inbox'&&!before.has(l.id)).length
/** What the server has from before, at the end of a list or the top of a conversation. */
export function Older({older,text}:{older:ReturnType<typeof useOlder>,text?:boolean}){
  return older.state==='none'?null:<div className="tk-older">{older.state==='idle'?<Btn tone="quiet" onClick={older.load}>{text?tr('Look for earlier ones'):tr('Get older mail')}</Btn>:
    older.state==='busy'?<><Spin/><span>{tr('Receiving older mail')}</span></>:<><span>{tr('{0} did not connect, the older mail is missing',older.name||'')}</span><Btn size="s" onClick={older.load}>{tr('Try again')}</Btn></>}</div>
}
