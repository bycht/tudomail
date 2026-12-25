export type CalendarItem={title:string,start:number,end?:number}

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

// Export one local calendar file. No recipients, invitations or remote write.
export function calendarFile(raw:unknown,now=Date.now()){
  if(!raw||typeof raw!=='object')return
  const {title,start,end}=raw as CalendarItem
  if(typeof title!=='string'||!title.trim()||title.length>2000||!valid(start)||
    end!==undefined&&(!valid(end)||end<=start))return
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Tudo Mail//Calendar//EN','BEGIN:VEVENT',
    'UID:'+crypto.randomUUID()+'@tudomail.local','DTSTAMP:'+iso(now),'DTSTART:'+iso(start),
    ...(end===undefined?[]:['DTEND:'+iso(end)]),'SUMMARY:'+calendarText(title.trim()),
    'END:VEVENT','END:VCALENDAR',''].map(line).join('\r\n')
}
