export type InboxMode='list'|'topics'|'people'
/** How the inbox is read: by time, by topic or by person. */
export function inboxMode(value:unknown):InboxMode{
  return value==='topics'||value==='people'?value:'list'
}
