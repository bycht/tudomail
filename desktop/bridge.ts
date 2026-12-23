import type { Letter } from '../src/model.ts'

export type PreviewResult = {letters: Letter[], skipped: number, error?:never} |
  {error:string,letters?:never, skipped?:never}
export type Outgoing = {to:string,subject:string,text:string}
export interface DesktopBridge {
  theme(value:'light'|'dark'):void
  preview(email:string,code:string):Promise<PreviewResult>
  cancelPreview():void
  visit(url:string): Promise<boolean>
  compose(draft:Outgoing): Promise<boolean>
}
declare global {
  interface Window { readonly breeze?: DesktopBridge }
}
