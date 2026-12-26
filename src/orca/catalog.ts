// Adapted from Orca, Copyright (c) 2026 Lovecast Inc. MIT, see LICENSE.txt and README.md.
// Lighter swatches keep the illustrated characters readable at 34 px.
export const backgrounds = {
  sky:'#deecff',snow:'#ffffff',lilac:'#e6ddff',pink:'#ffdfed',peach:'#ffdfcb',
  honey:'#fff1bc',leaf:'#dff4cb',mint:'#caf5ec',slate:'#c4d4eb',dusk:'#394663',night:'#202637'
}
export const COLORS: readonly string[] = Object.values(backgrounds)

// Keep stored ids stable when changing the picker.
export const BOT_AVATAR_OUTFITS = [
  'tie',
  'detective',
  'hard-hat',
  'reviewer',
  'night-shift',
  'artist',
  'scientist',
  'party',
  'security'
] as const

export type BotAvatarOutfit = (typeof BOT_AVATAR_OUTFITS)[number]

export const OUTFITS: readonly string[] = BOT_AVATAR_OUTFITS

/** The outfit to draw for a stored id; one this version doesn't know draws as none. */
export function wornBotOutfit(stored: string | null | undefined): BotAvatarOutfit | null {
  return BOT_AVATAR_OUTFITS.find((outfit) => outfit === stored) ?? null
}
