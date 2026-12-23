import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import clsx from 'clsx'
import { Avatar, Button, CopyButton, Sheet, SelectBox } from './ui.tsx'
import { useDemo, useInbox, useView, dismiss, finishOverlay, updateLetters, snooze, openLetter, finish, archiveSubscriptions } from './store.ts'
import { dateLabel, timeLabel, minute, day, pad, hour, safeUrl, complete, uniqueSources, sourceKey, getPhase, archiveRule } from './model.ts'
import type { Letter } from './model.ts'
import { Check, ChevronRight, Clock, Calendar, Later, DayIcon, Cal, SafeIcon, Success, ArrowUpRight, Info, Eye, LayersIcon, ShieldCheck, ExternalLink, Archive } from './icons.ts'

function useDelay(){
  const [busy,setBusy]=useState(false)
  const timer=useRef<number|undefined>(undefined)
  useEffect(()=>()=>clearTimeout(timer.current),[])
  function run(cb:()=>void){
    if(timer.current!==undefined)return
    setBusy(true)
    timer.current=window.setTimeout(()=>{
      timer.current=undefined
      cb()
      setBusy(false)
    },540)
  }
  return {busy,run}
}
function SafeLink({url,label}:{url:string,label:string}){
  const safe=safeUrl(url)
  const [visible,set]=useState(false)
  if(!safe)return null
  return <div className="safe-link">
    <button className="link-preview" onClick={()=>set(!visible)} aria-expanded={visible}>
      <span>{new URL(safe).hostname}</span>
      <span>{visible?'收起网址':'检查网址'}<ChevronRight size={14}/></span>
    </button>
    {visible&&<div className="url-full"><p>{safe}</p><div><CopyButton value={safe} quiet/>
      <a className="btn soft" href={safe} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{label}<ExternalLink size={15}/></a></div></div>}
  </div>
}

export function Application({letter:l}:{letter:Letter}) {
  const demo=useDemo()
  const {busy,run}=useDelay()
  const [success,setSuccess]=useState(false)
  const link=safeUrl(l.link)
  const credit=l.stamp==='claude'
  function send(){
    if (!demo) return
    run(()=>{
      updateLetters([l.id],complete('已提交申请'))
      setSuccess(true)
    })
  }
  return <Sheet title={success?'申请结果':demo?'确认申请':'查看申请'} className="application" lock={busy} onClose={success?finishOverlay:dismiss}>
    <section className="sheet-scroll">
      {success?<div className="receipt">
        <Success color="#1fb07d" size={62} trigger="none"/>
        <h2>申请已提交</h2>
        <p>申请还在审核中。这次操作只在示例邮箱内生效。</p>
        <div className="receipt-line"><Avatar l={l} size={32}/><span>{credit?'Claude API 试用额度':l.from+' · '+l.subject}</span>{credit&&<b>50 美元</b>}</div>
      </div>:demo?<>
        {credit?<div className="ticket">
          <div className="ticket-top"><Avatar l={l} size={38}/><b>Claude API</b><span>体验计划</span></div>
          <div className="ticket-amount"><strong>$50</strong> 美元试用额度</div>
          <div className="ticket-terms"><Check size={15}/>无需绑定信用卡<Check size={15}/>获批后 30 天内有效</div>
        </div>:<div className="source-line"><Avatar l={l}/><div><b>{l.from} · {l.subject}</b><p>{l.text}</p></div></div>}
        <dl className="terms">
          <div><dt>申请邮箱</dt><dd>demo@breeze.example</dd></div>
          {credit?<><div><dt>截止时间</dt><dd>{dateLabel(l.time+7*day)}</dd></div>
          <div><dt>审核时间</dt><dd>预计 3 个工作日</dd></div></>:<div><dt>审核结果</dt><dd>通过邮件通知</dd></div>}
        </dl>
        <div className="hint-row"><Info size={17}/>这是示例申请，只会更新本机状态，不会向 {l.from} 提交任何信息。</div>
      </>:<>
        <div className="source-line"><Avatar l={l}/><div><b>{l.from}</b><p>{l.address}</p></div></div>
        <h2>{l.subject}</h2>
        <p className="local-excerpt">{l.text.slice(0,420)}</p>
        {link&&<SafeLink url={link} label="前往申请"/>}
        <div className="hint-row"><ShieldCheck size={17}/>{link?'请核对发件人和网址，在服务商页面完成申请。':'未识别到申请入口。请查看邮件正文，按发件人的说明申请。'}</div>
      </>}
    </section>
    <footer className="sheet-foot">
      {!success&&<Button tone="quiet" onClick={()=>openLetter(l)} disabled={busy}><Eye size={15}/>查看原文</Button>}<i/>
      {success?<Button tone="main" onClick={finishOverlay}>完成<Check size={16}/></Button>:demo?
        <><Button disabled={busy} onClick={dismiss}>取消</Button><Button busy={busy} tone="main" onClick={send}>{busy?'正在提交':'确认申请'}</Button></>:
        <Button tone="main" onClick={()=>{finish([l.id],'已处理');finishOverlay()}}>标为已处理</Button>}
    </footer>
  </Sheet>
}

export function Subscriptions({ids}:{ids:string[]}){
  const list=useInbox().letters.filter(l=>ids.includes(l.id))
  const sources=uniqueSources(list)
  const demo=useDemo()
  const now=useView(s=>s.now)
  const {busy,run}=useDelay()
  const [selected,setSelected]=useState(()=>new Set(sources.map(sourceKey)))
  const [review,setReview]=useState(false)
  const [confirming,setConfirming]=useState<string>()
  const [reading,setReading]=useState<string>()
  const handled=sources.every(l=>getPhase(l,now)==='done'||l.result==='待确认退订')
  const manual=sources.filter(l=>l.result==='待确认退订')
  const success=sources.filter(l=>l.result==='已退订')
  const all=selected.size===sources.length
  const toCancel=sources.filter(l=>selected.has(sourceKey(l)))
  const canArchive=!!toCancel.length&&toCancel.every(l=>archiveRule(l))
  const ordered=handled ? [...manual,...sources.filter(l=>l.result!=='待确认退订')] :
    review?toCancel:sources
  function toggle(key:string){
    const next=new Set(selected)
    if(next.has(key))next.delete(key)
    else next.add(key)
    setSelected(next)
  }
  function apply(){
    if(!demo || handled) return
    run(()=>{
      const time=Date.now()
      updateLetters(ids,l=>{
        const keep=!selected.has(sourceKey(l))
        if(!keep&&l.stamp==='substack') return {...l,result:'待确认退订',later:undefined,read:true,finished:time}
        return {...l,...complete(keep?'已保留':'已退订',time)}
      })
      setReading(undefined)
    })
  }
  function manualDone(l:Letter){
    const group=list.filter(m=>sourceKey(m)===sourceKey(l))
    const date=list.find(m=>m.finished)?.finished || Date.now()
    updateLetters(group.map(l=>l.id),complete('已退订',date))
    setConfirming(undefined)
  }
  return <Sheet title={handled?'处理结果':review?demo?'确认退订':'确认自动归档':'管理订阅'} headingIcon={<LayersIcon color="#8866ef" size={34}/>}
    subtitle={handled?demo?`已退订 ${success.length} 项，保留 ${sources.length-success.length-manual.length} 项${manual.length?'，还有 '+manual.length+' 项待确认':''}`:'已整理所选订阅':
      review?demo?'请核对将要退订的来源。':'本次选中的邮件和之后导入的同类订阅将移入「已归档」。':demo?`选中要退订的来源。共 ${sources.length} 项订阅，${list.length} 封邮件。`:'选择要整理的来源，或点邮件数量查看网站退订入口。'}
    className="subscriptions" lock={busy} onClose={handled?finishOverlay:dismiss}>
    <section className="sheet-scroll">
      {!handled&&!review&&<button role="checkbox" aria-checked={all || (selected.size?'mixed':false)} className="select-all" onClick={()=>setSelected(new Set(all?[]:sources.map(sourceKey)))}>
        <SelectBox active={all} mixed={!!selected.size&&!all}/>全选<span>已选 {selected.size} 项</span>
      </button>}
      <div className="source-list">
        {ordered.map(l=>{
          const key=sourceKey(l)
          const group=list.filter(m=>sourceKey(m)===key)
          const checking=!review&&!handled
          const isManual=handled&&l.result==='待确认退订'
          const opened=reading===key
          return <div key={key} className="sub-wrap">
            <div className="sub-line">
              <button role={checking?'checkbox':undefined} aria-checked={checking?selected.has(key):undefined} disabled={busy}
                onClick={()=>checking?toggle(key):setReading(opened?undefined:key)}>
                {checking&&<SelectBox active={selected.has(key)}/>}<Avatar l={l} size={31}/>
                <span><b>{l.from}</b><small>{l.listId || l.address || l.subject}</small></span>
              </button>
              {handled?isManual?<Button tone="soft" onClick={()=>setConfirming(key)}>继续确认</Button>:
                <span className={clsx('sub-status',l.result==='已退订'&&'cancelled')}>{l.result==='已退订'&&<Check size={14}/>}{l.result}</span>:
                <button data-kubai-trigger="" className="peek-button" aria-label={'查看'+l.from+'邮件 · '+group.length+' 封'} aria-expanded={opened} onClick={()=>setReading(opened?undefined:key)}>{group.length} 封<ChevronRight size={14} trigger="parent"/></button>}
            </div>
            {confirming===key&&<div className="manual-confirm"><p>{l.from} 需要再确认一次。确定退订这份示例周报吗？</p>
              <Button tone="line" onClick={()=>setConfirming(undefined)}>稍后再说</Button>
              <Button tone="main" onClick={()=>manualDone(l)}>确认退订</Button></div>}
            {opened&&<div className="peek">
              {group.map(m=><div key={m.id}><b>{m.subject}</b><p>{m.text.slice(0,230)}</p></div>)}
              {!demo&&(l.link?<SafeLink url={l.link} label="前往退订"/>:<p>未找到可用的退订链接，请在原邮箱或发件人网站中操作。</p>)}
            </div>}
          </div>
        })}
      </div>
      {review&&!handled&&<div className="hint-row"><Info size={17}/>只会更改示例邮箱。{sources.length-selected.size>0?`未选中的 ${sources.length-selected.size} 项将保留。`:'原邮件会留在收件箱。'}</div>}
      {!demo&&!handled&&<div className="hint-row"><SafeIcon color="#4795ef" size={21}/>{review?'只在本机邮箱生效，不改变原邮箱的订阅。可在「设置」中停止自动归档。':!canArchive&&selected.size?'部分来信缺少订阅标识或发件地址，无法设置自动归档。':'信风只整理本机待办，实际退订请在发件人网站完成。'}</div>}
    </section>
    <footer className="sheet-foot">
      {handled?<><span className="sub-foot-result">{manual.length?'未确认的订阅将保留在待处理中':'原邮件已保留'}</span><i/><Button tone="main" onClick={finishOverlay}>{manual.length?'稍后处理':'完成'}</Button></>:
        review?<><Button disabled={busy} onClick={()=>setReview(false)}>返回修改</Button><i/>{demo?<Button tone="danger" busy={busy} onClick={apply}>{busy?'正在处理':`确认退订 ${selected.size} 项`}</Button>:
          <Button tone="main" disabled={!canArchive} onClick={()=>{archiveSubscriptions(list.filter(l=>selected.has(sourceKey(l))));finishOverlay()}}>自动归档 {selected.size} 项</Button>}</>:
        demo?<><Button tone="quiet" onClick={()=>{finish(ids,'已保留','已保留全部订阅');finishOverlay()}}>全部保留</Button><i/>
          <Button tone="main" disabled={!selected.size} onClick={()=>{setReview(true);setReading(undefined)}}>退订所选{selected.size?' '+selected.size+' 项':''}<ArrowUpRight size={15}/></Button></>:
        <><Button tone="line" disabled={!canArchive} onClick={()=>{setReview(true);setReading(undefined)}}><Archive size={16}/>自动归档</Button><i/><Button tone="main" disabled={!selected.size} onClick={()=>{
          finish(list.filter(l=>selected.has(sourceKey(l))).map(l=>l.id),'已处理','已整理所选订阅');finishOverlay()
        }}>标为已处理</Button></>}
    </footer>
  </Sheet>
}

function localDate(t:number) {
  const d=new Date(t)
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export function Snooze({ids}:{ids:string[]}) {
  const [start]=useState(()=>Date.now())
  const [date,setDate]=useState('')
  const tomorrow=new Date(start);tomorrow.setDate(tomorrow.getDate()+1);tomorrow.setHours(9,0,0,0)
  const monday=new Date(tomorrow)
  monday.setDate(monday.getDate()+(8-monday.getDay())%7)
  if(+monday===+tomorrow)monday.setHours(14)
  const options=[
    ['一小时后',start+hour,Clock],['明天上午',+tomorrow,DayIcon],['下周一',+monday,Cal]
  ] as const
  function choose(t:number) {
    if(!Number.isFinite(t)||t<=Date.now()){toast.error('请选择未来的时间');return}
    snooze(ids,t);finishOverlay()
  }
  return <Sheet title="稍后提醒" subtitle="到时会自动回到待处理列表。" headingIcon={<Later color="#efa63e" size={33}/>} className="snooze">
    <section className="sheet-scroll">
      {options.map(([name,time,Icon])=><button key={name} className="time-choice" data-kubai-trigger="" onClick={()=>choose(time)}>
        <Icon size={20} color="#5084e6" trigger="parent"/><b>{name}</b><span>{timeLabel(time,start,true)}</span><ChevronRight size={16}/></button>)}
      <label className="custom-time"><Calendar size={18} strokeWidth={1.7}/>自定义时间<input aria-label="自定义提醒时间" type="datetime-local" value={date} min={localDate(start+minute)} onChange={event=>setDate(event.target.value)}/></label>
    </section>
    <footer className="sheet-foot"><i/><Button onClick={dismiss}>取消</Button><Button tone="main" disabled={!date} onClick={()=>choose(new Date(date).getTime())}>确认提醒</Button></footer>
  </Sheet>
}
