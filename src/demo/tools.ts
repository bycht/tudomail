import {tr,language} from '../i18n.ts'
import type {Letter} from '../model.ts'
import type {LiveView} from '../live/program.ts'
import {cardSpec} from '../cards/older.ts'
import {momentOf,optionLabel} from '../cards/spec.ts'
import {dateOf} from '../when.ts'
import {now} from '../clock.ts'
import {day} from '../model.ts'

// The sample never asks a model. Three small programs show what a made tool can be,
// written the way the assistant writes them, with the facts of the open letter.
const quote=(value:unknown)=>JSON.stringify(value)
const before=(unit:string)=>/^[¥￥$€£]$/.test(unit)
function share(total:number,unit:string){
  return `const total = ${total}
const people = Math.min(6, Math.max(1, Math.round(Number(state.people ?? 3))))
const each = total / people
const show = value => ${before(unit)?quote(unit)+' + ':''}(Math.round(value * 100) / 100).toFixed(2).replace(/\\.00$/, '')${unit&&!before(unit)?' + '+quote(' '+unit):''}
return \`<div class="scale"><input type="range" name="people" min="1" max="6" value="\${people}" aria-label="${tr('How many people')}"><span class="amount">\${people}<small>${tr('people')}</small></span></div>
<dl><div><dt>${tr('Each')}</dt><dd>\${show(each)}</dd></div><div><dt>${tr('All together')}</dt><dd>\${show(total)}</dd></div><div><dt>${tr('I pay first')}</dt><dd class="warn">\${show(total - each)}</dd></div></dl>\``
}
function days(due:number,at:number){
  const left=Math.max(0,Math.ceil((due-at)/day)),dates=Array.from({length:left+1},(_,i)=>dateOf(due-i*day,at))
  return `const left = ${left}
const dates = ${quote(dates)}
const ahead = Math.min(left, Math.max(0, Number(state.ahead ?? ${Math.min(2,left)})))
return \`<div class="scale"><input type="range" name="ahead" min="0" max="${Math.max(1,left)}" value="\${ahead}" aria-label="${tr('How many days ahead')}"><span class="amount">\${ahead}<small>${tr('days')}</small></span></div>
<dl><div><dt>${tr('Left')}</dt><dd>\${left} ${tr('days')}</dd></div><div><dt>${tr('Due on')}</dt><dd>\${dates[0]}</dd></div><div><dt>${tr('Start on')}</dt><dd class="warn">\${dates[ahead]}</dd></div></dl>\``
}
function checks(items:string[]){
  return `const items = ${quote(items)}
const done = items.filter((_, i) => state['item' + i]).length
return \`<div class="stack">\${items.map((text, i) => \`<label><input type="checkbox" name="item\${i}" \${state['item' + i] ? 'checked' : ''}>\${esc(text)}</label>\`).join('')}</div>
<p class="muted">${tr('{0} of {1} done','${done}','${items.length}')}</p>
<copy label="${tr('Copy the list')}">\${items.map(text => '- ' + esc(text)).join('\\n')}</copy>\``
}
function itemsOf(l:Letter){
  const rows=cardSpec(l)?.rows?.map(r=>[r.label,r.value&&!/^\d+-\d+$/.test(r.value)?optionLabel(r.value):''].filter(Boolean).join(language()==='en'?', ':'，'))
  const lines=rows&&rows.length>1?rows:(l.text||l.summary||'').split(/[\n。！？!?]|\.\s/).map(s=>s.trim()).filter(s=>s.length>5&&s.length<60)
  return lines.slice(0,5)
}
export function sampleTool(l:Letter,want:string):LiveView|undefined{
  const goal=want.trim(),spec=cardSpec(l),due=momentOf(spec?.due??spec?.start)
  if(/摊|分|割|split|share|each/i.test(goal)&&spec?.amount)return {goal,source:share(spec.amount,spec.unit||'')}
  if(/天|日|day/i.test(goal)&&due)return {goal,source:days(due,now())}
  const items=itemsOf(l)
  if(/清单|列|表|一覧|リスト|list|table/i.test(goal)&&items.length)return {goal,source:checks(items)}
}
