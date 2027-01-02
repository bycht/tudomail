import type {ReactNode} from 'react'
import clsx from 'clsx'
import {Octopus} from '../brand/Octopus.tsx'

// Something outside on the left, Tako on the right. Until it is settled only a few dots go over.
// Then the line closes, and both ends come together as one large tick. Places with nothing in
// them have the octopus with the bubbles instead, so the two never look alike.
export const Linked=({on,children}:{on?:boolean,children:ReactNode})=><span className={clsx('tk-linked',on&&'is-on')} aria-hidden="true">
  <svg viewBox="0 0 232 112"><circle cx="56" cy="26" r="5"/><circle cx="46" cy="62" r="3"/><circle cx="66" cy="92" r="3.6"/><circle cx="176" cy="22" r="3.6"/><circle cx="186" cy="52" r="6"/><circle cx="172" cy="88" r="4"/></svg>
  <span><span>{children}</span></span><i><u/></i><span><span><Octopus/></span></span>
  <b><svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="14"/><path d="M8.4 14.3l3.9 3.9l7.4-8"/></svg></b>
</span>
