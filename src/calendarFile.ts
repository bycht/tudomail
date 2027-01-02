export type CalendarItem={title:string,start:number,end?:number,allDay?:boolean}

function calendarText(text:string){
  return text.replace(/\\/g,'\\\\').replace(/[,;]/g,'\\$&').replace(/\r\n?|\n/g,'\\n').replace(/[\u0000-\u001f\u007f]/g,'')
}
function line(text:string){
  const encoder=new TextEncoder()
  let bytes=0,result=''
  for(const char of text){
    const size=encoder.encode(char).byteLength
    if(bytes+size>75){result+='\r\n ';bytes=1}
    bytes+=size
    result+=char
  }
  return result
}
function iso(time:number){return new Date(time).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')}
function valid(value:number){
  return Number.isFinite(value)&&value>0&&value<253402300800000
}

const date=(time:number)=>{
  const d=new Date(time)
  return d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0')
}
function eventOf(raw:unknown,now:number){
  if(!raw||typeof raw!=='object')return
  const {title,start,end,allDay}=raw as CalendarItem
  if(typeof title!=='string'||!title.trim()||title.length>2000||!valid(start)||
    end!==undefined&&(!valid(end)||end<=start))return
  const next=new Date(start)
  next.setDate(next.getDate()+1)
  return ['BEGIN:VEVENT','UID:'+crypto.randomUUID()+'@tako-mail.local','DTSTAMP:'+iso(now),
    ...(allDay?['DTSTART;VALUE=DATE:'+date(start),'DTEND;VALUE=DATE:'+date(+next)]:
      ['DTSTART:'+iso(start),...(end===undefined?[]:['DTEND:'+iso(end)])]),
    'SUMMARY:'+calendarText(title.trim()),'END:VEVENT']
}
// Export one local calendar file. No recipients, invitations or remote write.
export function calendarFile(raw:unknown,now=Date.now()){
  const events=(Array.isArray(raw)?raw.slice(0,50):[raw]).map(item=>eventOf(item,now))
  if(!events.length||events.some(e=>!e))return
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Tako Mail//Calendar//EN',...events.flatMap(e=>e!),'END:VCALENDAR',''].map(line).join('\r\n')
}
