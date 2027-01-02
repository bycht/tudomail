import {useEffect,useState} from 'react'
import type {Letter} from '../model.ts'
import type {MailBody} from '../mailBody.ts'
import {Icon} from '../design/icons.tsx'
import {Poster} from '../demo/Poster.tsx'

// A picture from the email itself. Mail that only names its images gets a quiet tile.
const stored=new WeakMap<Blob,Promise<string[]>>()
function imagesIn(body:Letter['bodyHtml']):string[]|Promise<string[]>{
  if(!body)return []
  if(!(body instanceof Blob))return body.images||[]
  let reading=stored.get(body)
  if(!reading)stored.set(body,reading=body.text().then(text=>(JSON.parse(text) as MailBody).images||[]).catch(()=>[]))
  return reading
}
export function Picture({letter,index,name}:{letter:Letter,index:number,name:string}){
  const body=letter.bodyHtml
  const [images,show]=useState<string[]>(()=>{const list=imagesIn(body);return Array.isArray(list)?list:[]})
  useEffect(()=>{
    let active=true
    void Promise.resolve(imagesIn(body)).then(list=>{if(active)show(list)})
    return ()=>{active=false}
  },[body])
  const sample=letter.pictures?.[index]
  if(sample)return <Poster name={sample}/>
  const src=images[index]
  return src&&/^data:image\/(?:png|jpeg|webp|gif);base64,/.test(src)?<img src={src} alt={name} draggable={false}/>:
    <span className="tk-pic-none"><Icon name="Photo" size={22}/></span>
}
