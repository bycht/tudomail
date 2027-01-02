import {useLayoutEffect,useRef} from 'react'
import clsx from 'clsx'
import {Icon} from '../design/icons.tsx'
import {rise} from '../design/motion.ts'
import {holdToast,releaseToast,runToast,useToast} from '../toast.ts'
import {Spin} from './parts.tsx'

export function Toasts(){
  const t=useToast(s=>s.toast),ref=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{rise(ref.current,30)},[t?.n])
  return <div className="tk-toasts" role="status" aria-live="polite">{t&&<div key={t.n} ref={ref} className={clsx('tk-toast',t.icon==='ExclamationTriangle'&&'is-bad',t.leaving&&'is-leaving')} onMouseEnter={holdToast} onMouseLeave={releaseToast}>
    {t.busy?<Spin/>:<Icon name={t.icon} lit/>}<span>{t.text}</span>
    {t.action&&<button className="tk-btn is-on is-s" type="button" onClick={runToast}>{t.ring&&<svg className="tk-hold" viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="5.5"/><circle cx="7" cy="7" r="5.5" pathLength="1" style={{animationDuration:t.ring+'ms'}}/></svg>}<span>{t.action.label}</span></button>}
  </div>}</div>
}
