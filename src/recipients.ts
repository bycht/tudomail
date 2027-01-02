export function isAddress(address:string){
  return /^[\w.+%-]+@(?:[a-z0-9-]+\.)+[a-z]{2,63}$/i.test(address.trim())
}

/** Addresses that only send. */
export const sendsOnly=(address:string)=>/^(?:no[-_.]?reply|do[-_.]?not[-_.]?reply|mailer-daemon)(?:[+@._-]|$)/i.test(address)
export type Recipients={to:string,cc?:string,bcc?:string}
export const recipientLimit=50
export function addressList(input:string|undefined){
  return input?.split(/[,;，；]/).map(value=>value.trim()).filter(Boolean)||[]
}

// The same address in multiple fields is ambiguous, especially for Bcc.
// Only accept explicit, unique mailboxes and never promote a blind recipient.
export function recipients(input:Recipients){
  const seen=new Set<string>()
  for(const raw of [input.to,input.cc,input.bcc]){
    if(raw===undefined)continue
    if(typeof raw!=='string'||raw.length>13000||/[\x00-\x1f\x7f]/.test(raw))return
    for(const email of addressList(raw)){
      const key=email.toLowerCase()
      if(seen.has(key)||email.length>254||!isAddress(email)||email.startsWith('.')||email.includes('..')||email.includes('.@'))return
      seen.add(key)
    }
  }
  if(typeof input.to!=='string'||seen.size===0||seen.size>recipientLimit)return
  return {to:addressList(input.to),cc:addressList(input.cc),bcc:addressList(input.bcc)}
}

export function selectRecipients(input:Recipients,keep:(email:string)=>boolean){
  const select=(raw?:string)=>addressList(raw).filter(keep).join(', ')
  return {to:select(input.to),cc:select(input.cc)||undefined,bcc:select(input.bcc)||undefined}
}
