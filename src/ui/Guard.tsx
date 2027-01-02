import {Component,type ReactNode} from 'react'
import {tr} from '../i18n.ts'
import type {Task} from '../board.ts'
import {Icon} from '../design/icons.tsx'
import {Btn} from './parts.tsx'
import {copyAndSay} from '../links.ts'
import {go,open} from '../nav.ts'
import {look} from '../view.ts'

// When one piece breaks, only that piece is replaced. The mail itself is never affected.
type Props={name:'page'|'column'|'card'|'letter',task?:Task,children:ReactNode}
export class Guard extends Component<Props,{error?:Error}>{
  state:{error?:Error}={}
  static getDerivedStateFromError(error:Error){return {error}}
  render(){
    const {error}=this.state,{name,task,children}=this.props
    if(!error)return children
    const again=()=>this.setState({error:undefined})
    if(name==='card')return <section className="tk-card is-safe"><header className="tk-top"><h2>{task?.title}</h2><time>{task?.when}</time><p>{task?.letter.from}</p></header>
      <div className="tk-hole"><Icon name="ExclamationTriangle"/><span>{tr('This card could not be drawn. The email is still there')}</span></div>
      <footer className="tk-foot">{task&&<Btn onClick={()=>open(task.id,look().tab)}>{tr('Read the email')}</Btn>}<Btn onClick={again}>{tr('Try again')}</Btn></footer></section>
    return <Broken where={name==='column'?'is-col':name==='letter'?'is-letter':'is-page'} title={name==='column'?tr('This column did not open'):tr('This page did not open')}
      text={name==='column'?tr('The others work as usual.'):tr('All your mail is there. Look in the inbox, or open it again.')} copy={String(error.stack||error)}>
      <Btn onClick={again}>{name==='column'?tr('Try again'):tr('Open again')}</Btn>{name==='page'&&<Btn tone="quiet" onClick={()=>{again();go('inbox')}}>{tr('Go to the inbox')}</Btn>}</Broken>
  }
}
export function Broken({where,title,text,children,copy,icon='ExclamationTriangle'}:{where:'is-page'|'is-col'|'is-letter',title:string,text:string,children?:ReactNode,copy?:string,icon?:import('../design/icons.tsx').IconName}){
  return <div className={'tk-safe '+where} role="alert"><span className="tk-safe-ico"><Icon name={icon} className="is-24"/></span><b>{title}</b><p>{text}</p><div className="tk-line">{children}</div>
    {copy&&<button className="tk-err" type="button" onClick={()=>void copyAndSay(copy,tr('Copied, just send it to us'))}>{tr('Copy the error')}</button>}</div>
}
