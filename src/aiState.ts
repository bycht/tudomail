import {tr} from './i18n.ts'
import type {AccountState} from './prepared.ts'

// Why the assistant stopped, in words that say what to do about it.
export type Trouble={text:string,act:string,tone?:'is-bad'|'is-plain',way:'login'|'retry'|'plan'}
export function aiTrouble(account:AccountState):Trouble|undefined{
  const host=account.provider==='claude'?'Anthropic':account.provider==='compatible'?tr('the AI service'):'OpenAI'
  switch(account.error){
    case undefined:return
    case 'login':case 'expired':case 'denied':return {text:tr('The sign-in has expired. Sign in once more'),act:tr('Sign in'),tone:'is-bad',way:'login'}
    case 'scope':case 'unconfirmed':return {text:tr('Your ChatGPT account has not allowed the use of its plan yet'),act:tr('Allow it'),tone:'is-bad',way:'login'}
    case 'limit':return {text:tr('Today’s AI usage is used up. It goes on when the limit resets. Codes are still recognised.'),act:tr('Go on'),way:'retry'}
    case 'blocked':case 'policy':return {text:tr('{0} sent a web page instead of an answer. Check your network or proxy',host),act:tr('Try again'),tone:'is-bad',way:'retry'}
    case 'unavailable':case 'catalog':return {text:tr('GPT-6.3 Astra is not available right now. Paused, no other model is used in its place'),act:tr('Try again'),way:'retry'}
    case 'storage':return {text:tr('The AI settings could not be saved on this computer'),act:tr('Try again'),tone:'is-bad',way:'retry'}
    case 'legacy':return {text:tr('This connection is from an older version. Connect once more'),act:tr('Connect'),way:'login'}
    default:return {text:tr('Can’t reach {0}. Trying again in 5 minutes',host),act:tr('Try now'),tone:'is-plain',way:'retry'}
  }
}
