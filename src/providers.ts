// The local server chooses the fixed IMAP endpoint. No host or port from the input.
export const providers = {
  'qq.com': { title: 'QQ Mail', host: 'imap.qq.com' },
  '163.com': { title: 'NetEase 163', host: 'imap.163.com' },
  'gmail.com': { title: 'Gmail', host: 'imap.gmail.com' },
  'icloud.com': { title: 'iCloud', host: 'imap.mail.me.com' }
} as const

export function mailProvider(email:string) {
  const domain=email.trim().toLowerCase().split('@')[1]
  if (!Object.hasOwn(providers,domain)) return undefined
  return providers[domain as keyof typeof providers]
}

export const recentLimit = 10

export function mailPassword(host:string,value:string){
  // Google displays app passwords in groups, sometimes separated by non-breaking spaces.
  return host==='imap.gmail.com'||host==='smtp.gmail.com'?value.replace(/\s/g,''):value
}
