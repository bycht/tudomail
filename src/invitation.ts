import ICAL from 'ical.js'
import type {Invitation} from './versions.ts'

// Read identity and revision metadata only. Keep the attachment and all
// original indices intact. An RSVP or a multi-event export is not a revision.
export function invitation(files:{filename?:string|null,mimeType:string,content:ArrayBuffer|Uint8Array|string}[]):Invitation|undefined{
  const candidates=files.filter(f=>f.mimeType==='text/calendar'||f.filename?.toLowerCase().endsWith('.ics'))
  // Some senders attach the same invitation as both text/calendar and
  // a downloadable .ics. Accept duplicates only when their identities agree.
  if(!candidates.length||candidates.length>2)return
  const event=readEvent(candidates[0].content)
  if(event&&(candidates.length===1||JSON.stringify(event)===JSON.stringify(readEvent(candidates[1].content))))return event
}
function readEvent(raw:ArrayBuffer|Uint8Array|string):Invitation|undefined{
  if((typeof raw==='string'?raw.length:raw.byteLength)>256*1024)return
  try{
    const calendar=new ICAL.Component(ICAL.parse(typeof raw==='string'?raw:new TextDecoder().decode(raw)))
    const method=String(calendar.getFirstPropertyValue('method')||'').toUpperCase()
    if(calendar.name!=='vcalendar'||!['REQUEST','CANCEL','PUBLISH'].includes(method))return
    const events=calendar.getAllSubcomponents('vevent')
    if(events.length!==1)return
    const event=events[0]
    const uid=event.getFirstPropertyValue('uid')
    const sequence=Number(event.getFirstPropertyValue('sequence')??0)
    const instance=String(event.getFirstPropertyValue('recurrence-id')||'')
    if(typeof uid!=='string'||!uid.trim()||uid.length>512||!Number.isSafeInteger(sequence)||sequence<0)return
    const rsvp=method==='REQUEST'&&event.getAllProperties('attendee').some(a=>String(a.getParameter('rsvp')).toUpperCase()==='TRUE')
    return {uid,sequence,instance,rsvp,cancelled:method==='CANCEL'||String(event.getFirstPropertyValue('status')).toUpperCase()==='CANCELLED'}
  }catch{return}
}
