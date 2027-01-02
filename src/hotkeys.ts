import {useEffect,type RefObject} from 'react'
import {look,view} from './view.ts'
import {go,home,open,step} from './nav.ts'
import {canPin,pin,putBack,star,tick,toggleRead,trash} from './done.ts'
import {newPen,replyTo} from './pen.ts'
import {laterMenu,shutMenu} from './menus.ts'
import {isDone} from './lists.ts'
import {shownInbox,useStorage} from './store.ts'
import {isWait,tasksOn} from './board.ts'
import {now} from './clock.ts'
import {stage} from './stage.ts'
import {shutTop} from './panels/shut.ts'
import {pick,selectAll} from './select.ts'

// One key for everything that is done often. Keys act on the open letter, or on what the
// pointer or the keyboard focus is on.
export function useHotkeys(root:RefObject<HTMLElement|null>){
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.defaultPrevented||e.isComposing||e.altKey||useStorage.getState().broken||useStorage.getState().again!==undefined)return
      const s=look(),target=e.target as HTMLElement,k=e.key,mod=e.ctrlKey||e.metaKey
      const typing=target.matches?.('input:not([type=checkbox]):not([type=range]):not([type=radio]), textarea, [contenteditable="true"]')
      const stop=()=>e.preventDefault()
      if(mod&&k.toLowerCase()==='k'){stop();view({find:{query:'',hit:0},menu:undefined});return}
      if(mod&&k===','){stop();view({settings:'look'});return}
      if(s.welcome)return
      if(k==='Escape'){
        if(s.menu)shutMenu()
        else if(!shutTop()){
          if(s.picked.length||s.chosen.length)view({picked:[],chosen:[]})
          else if(s.open)home()
          else return
        }
        stop()
        return
      }
      if(typing||s.menu||s.popup||s.panel||s.settings||s.join||s.alias||s.drop||s.ask||s.find||s.ai||s.halt)return
      if(mod){if(k.toLowerCase()==='a'&&!e.shiftKey&&selectAll())stop();return}
      const host=stage(),under=(q:string)=>s.open?null:host?.querySelector<HTMLElement>(`${q}:is(:hover, :focus-within)`)??null
      const spot=under('.tk-spot'),row=under('.tk-wide .tk-row'),id=s.open??row?.dataset.row??spot?.dataset.id
      const l=id?shownInbox().letters.find(x=>x.id===id):undefined,many=!s.open&&s.picked.length?s.picked:undefined
      const press=(label:string)=>(spot??row)?.querySelector<HTMLElement>(label)
      const run:Record<string,()=>unknown>={
        c:()=>newPen(),'/':()=>view({find:{query:'',hit:0}}),j:()=>step(1),k:()=>step(-1),
        ArrowDown:()=>s.open&&step(1),ArrowUp:()=>s.open&&step(-1),
        1:()=>go('today'),2:()=>go('inbox'),3:()=>go('papers'),'?':()=>view({settings:'keys'}),
        f:()=>{const first=tasksOn(shownInbox().letters,now()).find(t=>!isWait(t));if(first){view({place:'today',tab:'do'});open(first.id,'do')}},
        e:()=>many?s.place==='done'?putBack(many):tick(many):id&&(l&&isDone(l)?putBack(id):tick(id)),
        h:()=>{const at=s.open?host?.querySelector('[aria-expanded][data-more]'):press('.tk-tools [aria-expanded], .tk-row-do .tk-ib:nth-last-child(2)');if(id&&at)laterMenu(at,many??[id],spot?id:undefined)},
        s:()=>l&&star(l.id),p:()=>id&&canPin(id)&&pin(id),u:()=>many?toggleRead(many):id&&toggleRead(id),r:()=>l&&replyTo(l),
        '#':()=>many?trash(many):l&&l.folder!=='trash'&&trash(l.id),
        x:()=>row&&l&&pick(l.id),
        Enter:()=>!target.matches('button, a')&&id&&!s.open&&open(id),
      }
      const action=run[k]
      if(!action||target.matches?.('button')&&(k==='Enter'||k===' '))return
      if(k==='Enter'&&s.open)return
      stop()
      action()
    }
    addEventListener('keydown',key)
    return ()=>removeEventListener('keydown',key)
  },[])
  // After something closes the keyboard still belongs to the app.
  useEffect(()=>{
    const timer=setInterval(()=>{if(document.activeElement===document.body&&document.hasFocus())root.current?.focus({preventScroll:true})},400)
    return ()=>clearInterval(timer)
  },[])
}
