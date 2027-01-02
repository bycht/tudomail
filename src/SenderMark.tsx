import {useEffect,useState} from 'react'
import {useData} from './store.ts'

// The real site icon of a company, when the reader allows looking it up. The letter mark
// shows until then. Import previews and the offline edition never need a network call.
const known=new Map<string,string|undefined>()
export function useSenderLogo(domain:string|undefined){
  const enabled=useData(s=>s.box==='local'&&s.onlineLogos)
  const [image,show]=useState(domain?known.get(domain):undefined)
  useEffect(()=>{
    const lookup=window.breeze?.senderLogo
    if(!enabled||!domain||!lookup){show(undefined);return}
    if(known.has(domain)){show(known.get(domain));return}
    let active=true
    void lookup(domain).then(url=>{
      const safe=url?.startsWith('data:image/png;base64,')?url:undefined
      known.set(domain,safe)
      if(active)show(safe)
    }).catch(()=>{})
    return ()=>{active=false}
  },[enabled,domain])
  return enabled?image:undefined
}
