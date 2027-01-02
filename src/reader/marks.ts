// Highlights inside a rendered email. Ranges are painted by the browser, so the document
// of the sender is not touched.
const name='tako-mark'
type Registry={get(name:string):Set<Range>|undefined,set(name:string,value:unknown):void}
const registry=()=>(globalThis.CSS as unknown as {highlights?:Registry}|undefined)?.highlights
export function markBody(root:ShadowRoot|null|undefined,marks:string[]|undefined){
  const all=registry(),Highlight=(globalThis as unknown as {Highlight?:new()=>Set<Range>}).Highlight
  if(!root||!marks?.length||!all||!Highlight)return
  const ranges:Range[]=[]
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  for(let node=walker.nextNode() as Text|null;node;node=walker.nextNode() as Text|null){
    for(const mark of marks){
      const at=mark?node.data.indexOf(mark):-1
      if(at<0)continue
      const range=document.createRange()
      range.setStart(node,at)
      range.setEnd(node,at+mark.length)
      ranges.push(range)
    }
  }
  if(!ranges.length)return
  let group=all.get(name)
  if(!group)all.set(name,group=new Highlight())
  for(const range of ranges)group.add(range)
  return ()=>{for(const range of ranges)group.delete(range)}
}
