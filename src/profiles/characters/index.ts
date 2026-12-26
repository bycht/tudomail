import { backgrounds, wornBotOutfit } from '../../orca/catalog.ts'
import { characters, type Character } from './characters.ts'
import { accessory } from './outfits.ts'
import { lighting, paints } from './paint.ts'

export const MASCOTS = Object.keys(characters) as Character[]

const tints:Record<Character,keyof typeof backgrounds>={
  mail:'sky',tabby:'honey',bot:'lilac',penguin:'sky',sprout:'leaf',
  cloud:'mint',pup:'peach',ghost:'lilac',frog:'leaf',bunny:'pink',
  star:'honey',otter:'peach',planet:'lilac',whale:'sky',berry:'pink',
  panda:'sky',cocoa:'peach',octopus:'pink',chick:'honey',fox:'mint'
}
export const mascotBackground=(id:string)=>backgrounds[tints[mascotId(id)]]

// Older previews stored Orca's sheet IDs. Resolve them at display time so
// opening an existing address book never rewrites its profile data.
const previous:Record<string,Character>={
  A1:'penguin', B1:'sprout', D1:'ghost', E1:'pup', F1:'whale', G1:'berry',
  H1:'panda', H2:'cloud', I1:'chick', J1:'tabby', K2:'star', L2:'cocoa',
  M1:'octopus', N1:'bot', O1:'fox', P3:'otter', Q1:'frog', R3:'planet',
  S2:'mail', T1:'bunny'
}

export function mascotId(id:string):Character {
  if(Object.hasOwn(characters,id))return id as Character
  return Object.hasOwn(previous,id)?previous[id]:'mail'
}

// Only local paths and colours go into the SVG. The user's background is
// applied separately, so picking another swatch reuses the same image.
export function mascotSvg(id:string,outfit?:string){
  const character=characters[mascotId(id)]
  const worn=wornBotOutfit(outfit)
  const art=character.art+(worn?accessory(character,worn):'')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <defs>${lighting}${paints(art)}</defs><g filter="url(#shadow)">${art}</g>
  </svg>`
}

// Many messages can share one sender. Cache by known character and outfit
// only, independent of size and the number of custom background colours.
const images=new Map<string,string>()
export function mascotUrl(id:string,outfit?:string){
  const name=mascotId(id)
  const worn=wornBotOutfit(outfit)
  const key=name+'-'+(worn??'')
  let image=images.get(key)
  if(!image){
    image='data:image/svg+xml,'+encodeURIComponent(mascotSvg(name,worn??undefined))
    images.set(key,image)
  }
  return image
}
