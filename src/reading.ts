import {useMemo} from 'react'
import {useAI,useData} from './store.ts'
import {useMail} from './sync.ts'
import {readyReply} from './route.ts'
import type {Letter} from './model.ts'

// Letters the assistant is still looking at. They hold their place on Today.
export function useReading():{letters:Letter[],first:boolean,waiting:boolean,done:number,total:number}{
  const progress=useAI(s=>s.progress),demo=useData(s=>s.box==='demo'),letters=useData(s=>s.local.letters),cursors=useData(s=>s.local.cursors),status=useMail(s=>s.status)
  return useMemo(()=>{
    if(demo)return {letters:[],first:false,waiting:false,done:0,total:0}
    const pending=progress.size?letters.filter(l=>progress.has(l.id)&&l.kind!=='newsletter'&&!l.plan?.provisional&&!readyReply(l)):[]
    const total=letters.filter(l=>l.folder==='inbox'&&!l.history).length
    // The very first sync shows how far it is instead of the date.
    const first=pending.length>=5&&!letters.some(l=>l.finished)
    return {letters:pending.slice(0,3),first,done:Math.max(0,total-progress.size),total,
      waiting:!letters.length&&!cursors&&Object.values(status).some(s=>s.busy)}
  },[progress,demo,letters,cursors,status])
}
