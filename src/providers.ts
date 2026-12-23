// The local server chooses the fixed IMAP endpoint. No host or port from the input.
export const providers = {
  'qq.com': { title: 'QQ 邮箱', host: 'imap.qq.com' },
  '163.com': { title: '网易 163', host: 'imap.163.com' },
  'gmail.com': { title: 'Gmail', host: 'imap.gmail.com' },
  'icloud.com': { title: 'iCloud', host: 'imap.mail.me.com' }
} as const

export function mailProvider(email:string) {
  const domain=email.trim().toLowerCase().split('@')[1]
  if (!Object.hasOwn(providers,domain)) return undefined
  return providers[domain as keyof typeof providers]
}

export const recentLimit = 10
