// Browser-side checks for the local development server. Excluded from production.
export async function accessibility(){
  if(!window.axe)await new Promise((resolve, reject)=>{
    const script=document.createElement('script')
    script.src='/node_modules/axe-core/axe.min.js'
    script.onload=resolve
    script.onerror=reject
    document.head.appendChild(script)
  })
  const results=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})
  return results.violations.map(v=>({
    id:v.id,impact:v.impact,count:v.nodes.length,
    items:v.nodes.slice(0,4).map(n=>[n.target.join(' '),n.failureSummary])
  }))
}
export function layout(){
  const selector='body,.app,.workspace,.sheet,.sheet-scroll,.card-content,.meta,.cta-row,.read-original,.tab-line,.action-card,.mail-row,.card-extra,.quick-replies,.popup,.code-block,.sheet-foot,.edit-controls,.time-choice,.source-line,.paste-inputs,.segments,.editor,.setting,.ticket,.custom-time,.reader-from,.date-line,.meta b,.sheet-title,.opt'
  return [...document.querySelectorAll(selector)].filter(e=>e.clientWidth && e.scrollWidth - e.clientWidth>2).map(e=>[e.className,e.clientWidth,e.scrollWidth])
}
