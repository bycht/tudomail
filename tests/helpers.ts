import {tasksOn} from '../src/board.ts'
import {conversations,type ContactBook} from '../src/contacts.ts'
import type {Letter} from '../src/model.ts'

/** A plain card, the way the assistant answers for mail that asks for something. */
export const withCard=(l:Letter):Letter=>l.plan||l.reviewed||!['reply','action','offer'].includes(l.kind)?l:
  {...l,plan:{action:'complete',title:l.subject,detail:'',draft:'',blocks:[],spec:{kind:'note'}}}
/** What Today holds at a moment, as letter ids. */
export const onToday=(letters:Letter[],now:number)=>tasksOn(letters.map(withCard),now).map(t=>t.id)
/** The conversation an address ends up in. */
export const keyOf=(address:string,book?:ContactBook,from=address)=>
  conversations([{id:address,address,from,subject:'',text:'',time:1,folder:'inbox',kind:'read'}],book)[0].key
