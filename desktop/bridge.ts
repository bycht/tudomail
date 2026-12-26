import type { APIInput, APIResult, AccountState, Connection, MailExcerpt, Preparation } from '../src/prepared.ts'
import type { Language } from '../src/i18n.ts'
import type { MailClient } from '../src/mailAccounts.ts'
import type { Letter } from '../src/model.ts'
import type { NoticeBridge } from '../src/notices.ts'
import type { TranslationRequest, TranslationResult } from '../src/translationApi.ts'
import type { AvatarApi } from '../src/avatarApi.ts'

export type PreviewResult = {letters: Letter[], skipped: number, error?:never} |
  {error:string,letters?:never, skipped?:never}
export type Outgoing = {to:string,subject:string,text:string}
export interface DesktopBridge {
  avatars?:AvatarApi
  senderLogo?(domain:string):Promise<string|undefined>
  bodyImages?(urls:string[]):Promise<(string|null)[]>
  saveText?(text:string):Promise<boolean>
  saveCalendar?(item:import('../src/calendarFile.ts').CalendarItem):Promise<boolean>
  notices?:NoticeBridge
  mail:MailClient
  ai: {
    status():Promise<AccountState>
    checkKey(input:APIInput):Promise<APIResult>
    clearKey():void
    connect(input:Connection):Promise<AccountState>
    resume():Promise<AccountState>
    disconnect():Promise<AccountState>
    cancel():void
    prepare(input:MailExcerpt):Promise<Preparation>
    translate(input:TranslationRequest):Promise<TranslationResult>
    cancelTranslation?():void
    cancelReplyTranslation?():void
  }
  theme(value:'light'|'dark',lang:Language):void
  preview(email:string,code:string):Promise<PreviewResult>
  cancelPreview():void
  visit(url:string): Promise<boolean>
  openMailLink(url:string): Promise<boolean>
  compose(draft:Outgoing): Promise<boolean>
}
declare global {
  interface Window { readonly breeze?: DesktopBridge }
}
