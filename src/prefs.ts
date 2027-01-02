import {cardKinds,type CardKind} from './cards/spec.ts'

// Settings that came with the new interface. Older profiles get the defaults.
export type Hold=0|1|2
export type Preferences={
  /** Open the next one after finishing a letter. */
  autoNext:boolean
  /** How long a message waits before it leaves. */
  hold:Hold
  /** Tone of drafts the assistant writes. */
  tone:Tone
  signature:string
  /** Mark the lines that matter in yellow. */
  marks:boolean
  /** When to remind about things due today. */
  ahead:Ahead
  /** One notification in the morning with what is due. */
  digest:boolean
  /** The day of the last morning notification. */
  digested:string
  /** The assistant looks at new mail by itself. */
  autoRead:boolean
  /** How many emails it read today, to show in the settings. */
  readToday:{day:string,n:number}
  /** What the reader said mail from a sender is about. The assistant follows it. */
  casts:Record<string,CardKind>
  /** First launch is over: a mailbox was added or the sample was opened. */
  welcomed:boolean
}
export const holdTimes=[5000,10000,30000] as const
export const tones=['casual','plain','formal'] as const
export type Tone=typeof tones[number]
export const aheads=['hour','three','day','off'] as const
export type Ahead=typeof aheads[number]
const pick=<T>(list:readonly T[],value:unknown,fallback:T)=>list.includes(value as T)?value as T:fallback
export function preferences(saved:Partial<Preferences>={}):Preferences{
  return {
    autoNext:saved.autoNext!==false,hold:pick([0,1,2] as const,saved.hold,0),tone:pick(tones,saved.tone,'plain'),
    signature:typeof saved.signature==='string'?saved.signature:'',marks:saved.marks!==false,
    ahead:pick(aheads,saved.ahead,'three'),digest:saved.digest===true,digested:typeof saved.digested==='string'?saved.digested:'',autoRead:saved.autoRead!==false,
    readToday:typeof saved.readToday?.n==='number'&&typeof saved.readToday.day==='string'?saved.readToday:{day:'',n:0},
    casts:Object.fromEntries(Object.entries(saved.casts||{}).filter(([,kind])=>cardKinds.includes(kind))),
    // A profile that exists from before has been through its first launch.
    welcomed:saved.welcomed??Object.keys(saved).length>0,
  }
}
