import {useEffect,useMemo,useRef,useState} from 'react'
import clsx from 'clsx'
import {tr} from '../i18n.ts'
import type {ContactAvatar,Conversation} from '../contacts.ts'
import {contactMatches,mergeMany,setContactProfile,splitContact} from '../contacts.ts'
import type {AvatarFailure} from '../avatarApi.ts'
import {Icon} from '../design/icons.tsx'
import {Btn,Ib,Seg,Spin} from '../ui/parts.tsx'
import {Face,firstLetter,talkWho} from '../ui/Face.tsx'
import {land,rectOf} from '../design/motion.ts'
import {inbox,pref,saveContacts,useData,useInbox,useProfileName} from '../store.ts'
import {useView,view} from '../view.ts'
import {closeOver,stage} from '../stage.ts'
import {isCompany,isSelf,talkById,talksOf} from '../lists.ts'
import {partName} from '../board.ts'
import {listed,spaced} from '../cards/words.ts'
import {pickFiles} from '../outgoing.ts'
import {toast} from '../toast.ts'
import {Over} from './Over.tsx'
import {onShut} from './shut.ts'
import {reef,type Pick} from './reef.ts'
import {squareOf,stencilOf} from './pictures.ts'

// People: what stands for them, who is the same person, and who is not.
export function FolkBoxes(){
  const panel=useView(s=>s.panel),box=useInbox()
  if(!panel||panel.kind==='name')return null
  if(panel.kind==='face'&&panel.key==='me')return <FaceBox key="me" me/>
  const talk=talkById(box,'@'+panel.key)
  if(!talk)return null
  return panel.kind==='face'?<FaceBox key={panel.key} talk={talk}/>:panel.kind==='merge'?<MergeBox key={panel.key} talk={talk}/>:<SplitBox key={panel.key} talk={talk}/>
}
const shut=(name:string)=>closeOver(name,()=>view({panel:undefined}))

// ---- a picture ----
type Tab='mark'|'word'|'pic'|'draw'
const failures=(error:AvatarFailure)=>error==='signed-out'?tr('Codex on this computer is not signed in'):error==='usage-limit'?tr('Nothing was drawn, today’s usage is used up'):error==='timed-out'?tr('It took too long. Try once more'):
  error==='unavailable'?tr('There is no Codex on this computer to draw with'):tr('Nothing came out. Put it another way')
function FaceBox({talk,me}:{talk?:Conversation,me?:boolean}){
  const mine=useData(s=>s.face),profile=useProfileName(),name=me?profile||tr('Me'):talk!.name,now=me?mine:talk!.profile.avatar??(talk!.members.length===1?talk!.members[0].profile.avatar:undefined)
  const company=!me&&!!talk&&isCompany(talk.primary.address,talk.primary.from),org=company?' is-org':''
  const [tab,show]=useState<Tab>('mark'),[at,put]=useState<Pick>(),[word,setWord]=useState(now?.kind==='word'?now.word:firstLetter(name)),[image,setImage]=useState<string>(),[bad,setBad]=useState('')
  const [say,setSay]=useState(''),[glyph,setGlyph]=useState<string>(),[drawing,draw]=useState<string>(),field=useRef<HTMLDivElement>(null),api=useRef<ReturnType<typeof reef>>(undefined)
  const mode=tab==='word'?'word' as const:tab==='draw'?drawing?'wait' as const:glyph?'draw' as const:'word' as const:'mark' as const,shownWord=tab==='word'?word:''
  const seed=useMemo(()=>[...name].reduce((n,c)=>(n*31+c.codePointAt(0)!)%997,7),[name])
  useEffect(()=>{
    if(tab==='pic'||!field.current)return
    const start=at??(now?.kind==='mark'?{s:now.mark,c:now.dye}:now&&'dye' in now?{s:0,c:now.dye}:undefined)
    const made=api.current=reef(field.current,{mode,word:shownWord,glyph:glyph||'',org:!!company,seed,at:start,pick:put})
    put(made.now())
    return ()=>{made.stop();api.current=undefined}
  },[tab==='pic'])
  useEffect(()=>api.current?.set({mode,word:shownWord,glyph:glyph||''},true),[mode,glyph,tab])
  useEffect(()=>api.current?.set({word:shownWord}),[shownWord])
  const cancel=()=>{if(drawing)void window.breeze?.avatars?.cancel(drawing);draw(undefined)}
  const leave=()=>{cancel();void shut('face')}
  useEffect(()=>onShut('face',leave))
  const avatar:ContactAvatar|undefined=tab==='pic'?image?{kind:'image',src:image}:undefined:!at?undefined:tab==='mark'?{kind:'mark',mark:at.s,dye:at.c}:tab==='word'?word?{kind:'word',word,dye:at.c}:undefined:glyph&&!drawing?{kind:'glyph',src:glyph,dye:at.c}:undefined
  const save=(next:ContactAvatar|undefined)=>{
    if(me){const was=mine;pref({face:next});return ()=>pref({face:was})}
    return saveContacts(setContactProfile(inbox().contacts,talk!,undefined,{...talk!.profile,avatar:next}))
  }
  const use=()=>{
    if(!avatar)return
    const source=document.querySelector<HTMLElement>('.tk-reef [aria-selected="true"], .tk-faces-pic > .tk-av'),from=source?rectOf(source):undefined,copy=source?.cloneNode(true) as HTMLElement|undefined
    void shut('face').then(()=>{
      const undo=save(avatar)
      toast(tr('The picture is changed'),{icon:'Check',undo})
      requestAnimationFrame(()=>land(copy??null,from,stage()?.querySelector<HTMLElement>(me?'.tk-me .tk-av':'.tk-folk-av > .tk-av')??null))
    })
  }
  const add=async(file:File|undefined)=>{
    if(!file)return
    setBad('')
    if(!/^image\/(?:png|jpeg|webp)$/.test(file.type)){setBad(tr('This is not a picture that works here'));return}
    if(file.size>10*1024*1024){setBad(tr('This picture is larger than 10 MB'));return}
    try{setImage(await squareOf(file))}catch(e){setBad(e instanceof Error&&e.message==='small'?tr('This one is too small. It takes at least 128 pixels each way'):tr('This picture can’t be opened'))}
  }
  const ask=async()=>{
    const maker=window.breeze?.avatars
    if(!say.trim()||drawing)return
    setBad('')
    if(!maker){setBad(tr('Drawing only works in the desktop app'));return}
    const id=crypto.randomUUID()
    draw(id)
    try{
      const agents=await maker.agents()
      if(!agents.length){setBad(failures('unavailable'));return}
      const result=await maker.generate({requestId:id,description:say.trim(),agent:agents[0]})
      if(!result.ok){if(result.error!=='canceled')setBad(failures(result.error));return}
      setGlyph(await stencilOf(result.dataUrl))
    }catch{setBad(failures('failed'))}
    finally{draw(d=>d===id?undefined:d)}
  }
  const note=tab==='draw'?bad||(drawing?tr('Drawing, about half a minute'):glyph?tr('Drag to pick the colours'):tr('Uses the Codex you are signed in to on this computer, and sends this line only')):tab==='pic'?bad||(image?tr('The middle part is used'):' '):''
  const title=me?tr('Change my picture'):tr('A picture for{0}',spaced(name))
  return <Over name="face" shut={tr('Close')} onShut={leave} z={53}><section className="tk-dialog tk-join tk-faces" role="dialog" aria-label={title} data-box=""><header><h2>{title}</h2><Ib icon="XMark" label={tr('Close')} tip={false} onClick={leave}/></header>
    <p className="tk-dim">{tr('It changes on this computer only, nobody else sees it')}</p>
    <Seg<Tab> full label={tr('What to use')} value={tab} onPick={t=>{if(t!==tab){cancel();setBad('');show(t)}}} options={[{key:'mark',label:tr('Pattern')},{key:'word',label:tr('Letter')},{key:'pic',label:tr('Picture')},{key:'draw',label:tr('Let AI draw')}]}/>
    {tab==='word'&&<div className="tk-line tk-faces-row"><label className="tk-field"><input type="text" value={word} onChange={e=>setWord([...e.target.value.trim()].at(-1)||'')} aria-label={tr('Which letter')}/></label><span className="tk-sub">{tr('One letter, the first of the name unless you change it')}</span></div>}
    {tab==='draw'&&<div className="tk-line tk-faces-row"><label className="tk-field" style={{flex:1}}><input type="text" value={say} maxLength={200} placeholder={tr('What should it be')} onChange={e=>setSay(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();void ask()}}} aria-label={tr('What should it be')}/></label>
      {drawing?<Btn onClick={cancel}><Spin/> {tr('Stop')}</Btn>:<Btn icon="Sparkles" disabled={!say.trim()} onClick={()=>void ask()}>{glyph?tr('Draw another'):bad?tr('Try again'):tr('Draw')}</Btn>}</div>}
    {tab!=='pic'?<div className={clsx('tk-reef',tab==='word'&&'is-word',tab==='draw'&&'is-draw')} role="listbox" tabIndex={0} aria-label={tr('Drag to choose. The one in the middle is it')} ref={field}/>:
      image?<div className="tk-faces-drop tk-faces-pic"><span className={'tk-av'+org} aria-hidden="true"><img src={image} alt=""/></span><Btn size="s" onClick={()=>void pickFiles(false,'image/png,image/jpeg,image/webp').then(([f])=>add(f))}>{tr('Take another')}</Btn></div>:
      <button className="tk-drop tk-faces-drop" type="button" onClick={()=>void pickFiles(false,'image/png,image/jpeg,image/webp').then(([f])=>add(f))} onDragOver={e=>{e.preventDefault();e.stopPropagation()}} onDrop={e=>{e.preventDefault();e.stopPropagation();void add(e.dataTransfer.files[0])}}><Icon name="Photo" size={22}/><b>{tr('Drop a picture here, or click to choose')}</b><span>{tr('PNG, JPG or WebP, up to 10 MB')}</span></button>}
    {note&&<p className={clsx('tk-help tk-faces-note',bad&&'is-bad')}>{note}</p>}
    <footer>{tab!=='pic'&&<Btn tone="quiet" icon="Shuffle" disabled={!!drawing} onClick={()=>api.current?.shuffle()}>{tr('Another lot')}</Btn>}{now&&<Btn tone="quiet" onClick={()=>void shut('face').then(()=>{const undo=save(undefined);toast(tr('Back to how it was'),{icon:'Check',undo})})}>{tr('Use the original')}</Btn>}
      <span className="tk-grow"/><Btn tone="quiet" onClick={leave}>{tr('Cancel')}</Btn><Btn tone="pri" disabled={!avatar} onClick={use}>{tr('Use this one')}</Btn></footer></section></Over>
}

// ---- the same person ----
function MergeBox({talk}:{talk:Conversation}){
  const box=useInbox(),[q,type]=useState(''),[picks,pick]=useState<string[]>([]),[name,setName]=useState(talk.name),word=q.trim().toLowerCase()
  const all=talksOf(box).filter(t=>t.key!==talk.key&&!isSelf(t)),list=all.filter(t=>contactMatches(t,word)).slice(0,word?8:5),chosen=picks.map(k=>all.find(t=>t.key===k)).filter((t):t is Conversation=>!!t)
  const leave=()=>void shut('merge')
  useEffect(()=>onShut('merge',leave))
  const go=()=>void shut('merge').then(()=>{
    const book=mergeMany(inbox().contacts,talk,chosen),group=book.groups?.[talk.key]
    if(group&&name.trim())group.profile={...group.profile,name:name.trim().slice(0,48)}
    const undo=saveContacts(book)
    toast(tr('One conversation with{0} now',spaced(listed(chosen.map(t=>t.name)))),{icon:'Users',undo})
  })
  return <Over name="merge" shut={tr('Close')} onShut={leave} z={53}><section className="tk-dialog tk-join" role="dialog" aria-label={tr('Merge contacts')} data-box=""><header><h2>{tr('Who else is{0}',spaced(talk.name))}</h2><Ib icon="XMark" label={tr('Close')} tip={false} onClick={leave}/></header>
    <label className="tk-field"><Icon name="MagnifyingGlass"/><input type="text" value={q} placeholder={tr('Name or address')} onChange={e=>type(e.target.value)} aria-label={tr('Name or address')}/></label>
    <div className="tk-picks">{list.map(t=><label key={t.key} className="tk-mi"><Face who={talkWho(t)} size={28}/><span>{t.name}</span><small>{t.primary.address}</small><input className="tk-box" type="checkbox" checked={picks.includes(t.key)} onChange={()=>pick(picks.includes(t.key)?picks.filter(k=>k!==t.key):[...picks,t.key])} aria-label={tr('Select {0}',t.name)}/></label>)}
      {!list.length&&<p className="tk-dim" style={{padding:'12px 10px'}}>{tr('Nobody by that name')}</p>}</div>
    {!!chosen.length&&<label className="tk-label"><span>{tr('Called from now on')}</span><span className="tk-line"><span className="tk-avs">{[talk,...chosen].slice(0,4).map(t=><Face key={t.key} who={talkWho(t)} size={32}/>)}</span><span className="tk-field" style={{flex:1}}><input type="text" value={name} maxLength={48} onChange={e=>setName(e.target.value)} aria-label={tr('Called from now on')}/></span></span></label>}
    <p className="tk-sub">{tr('Old and new mail is shown in one line. Answers still go to the address that wrote.')}</p>
    <footer><Btn tone="quiet" onClick={leave}>{tr('Cancel')}</Btn><Btn tone="pri" disabled={!chosen.length} onClick={go}>{tr('Merge')}</Btn></footer></section></Over>
}
// ---- not the same person ----
function SplitBox({talk}:{talk:Conversation}){
  const [at,pick]=useState<string>(),leave=()=>void shut('split')
  const count=(address:string)=>{const n=talk.letters.filter(l=>(l.folder==='sent'||l.previous==='sent'?l.to||'':l.address).toLowerCase().includes(address)).length;return n===1?tr('1 email'):tr('{0} emails',n)}
  useEffect(()=>onShut('split',leave))
  const go=()=>void shut('split').then(()=>{
    const member=talk.members.find(m=>m.id===at)
    if(!member)return
    const undo=saveContacts(splitContact(inbox().contacts,talk,member.id))
    toast(tr('{0} has its own conversation now',member.address),{icon:'ArrowsPointingOut',undo})
  })
  return <Over name="split" shut={tr('Close')} onShut={leave} z={53}><section className="tk-dialog tk-join" role="dialog" aria-label={tr('Split off an address')} data-box=""><header><h2>{tr('Which address to split off')}</h2><Ib icon="XMark" label={tr('Close')} tip={false} onClick={leave}/></header>
    <div className="tk-picks">{talk.members.map(m=><label key={m.id} className="tk-mi"><input className="tk-box" type="radio" name="split" checked={at===m.id} onChange={()=>pick(m.id)} aria-label={m.address}/><span>{m.address}</span><small>{[partName(m.from||m.address,talk.name),count(m.address)].join(tr(', '))}</small></label>)}</div>
    <p className="tk-sub">{tr('Its mail, name and picture go along into a conversation of its own.')}</p>
    <footer><Btn tone="quiet" onClick={leave}>{tr('Cancel')}</Btn><Btn tone="pri" disabled={!at} onClick={go}>{tr('Split')}</Btn></footer></section></Over>
}
