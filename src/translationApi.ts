import {hasSensitiveContent} from './localCodes.ts'

export type RewriteStyle='short'|'kind'
/** rewrite: the writer’s own draft, in its own language. target is not used for it. */
export type TranslationRequest={texts:string[],target:string,purpose?:'read'|'reply'|'detect'|'rewrite',context?:string,style?:RewriteStyle}
export type TranslationResult={texts:string[],source:string,error?:never}|{error:string,texts?:never,source?:never}
// Both chunking and the desktop redactor must agree where a protected span ends.
export const translationLiteral=/\{choice\}|(?:https?:\/\/|www\.|mailto:)[^\s<>"「」，。！？、]+(?<![.,!?;:])|[\w.%+-]{1,128}@[\w.-]*\w|\p{Nd}+(?:[.,:/-]\p{Nd}+)*|[\r\n\t]+/giu

// Check a whole letter before splitting it. The desktop boundary checks each batch again.
const credential=/-----BEGIN (?:\w+ )?PRIVATE KEY-----|(?:sk-|ghp_|github_pat_|xox[baprs]-)[\w-]{12,}|\bbearer\s+\S+|(?:password|passphrase|api[ _-]?key|access[ _-]?token|refresh[ _-]?token|client[ _-]?secret|密[码碼]|密[钥鑰]|口令|パスワード|暗証番号)\s*(?::|：|=|is\b|[是为為])\s*\S+|助[记記][词詞]|\bseed phrase\b/iu
export function translationSensitive(text:string){
  return hasSensitiveContent(text,credential)
}
