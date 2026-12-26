import type { BotAvatarOutfit } from '../../orca/catalog.ts'
import type { characters, Character } from './characters.ts'
import { dot, fill, glint, line, mirror, move, oval, plate, tile } from './paint.ts'

const detective =
  plate('M38 -7Q40 -29 64 -29T90 -7Z','toast',3)+
  line('M58 -27Q52 -20 52 -10M70 -27Q76 -20 76 -10','#ce9056',3)+
  plate('M31 -2Q29 -6 39 -10Q64 -17 89 -10Q99 -6 97 -2Q94 1 88 -1Q64 -6 40 -1Q34 1 31 -2Z','caramel',3)+
  dot(64,-29,5,3,'#ae6537')
const helmet =
  plate('M33 -6Q34 -29 64 -29Q94 -29 95 -6Z','lemon',3.2)+
  tile(57,-31,14,24,5,'lemon',3)+
  tile(27,-10,74,11,5,'lemon',3)
const beret =
  move(62,-10,
    line('M0 -9L2 -18','#ba4140',5.8)+
    plate('M-26 6Q-37 6 -35 -2C-31 -16 -1 -18 16 -12Q40 -3 23 6V10H-26Z','coral',3)+
    glint(15,-3,5),-10)
const cap =
  plate('M36 -8L29 -16Q26 -20 34 -23Q64 -35 94 -23Q102 -20 99 -16L92 -8Z','blue',3.5)+
  plate('M36 -9Q64 -13 92 -9Q96 0 88 1Q64 -3 40 1Q32 0 36 -9Z','ink',3)+
  plate('M64 -25L72 -22Q73 -13 64 -10Q55 -13 56 -22Z','lemon',2.6)
const party =
  move(53,0,
    plate('M-18 -1L-3 -32Q0 -37 3 -32L18 -1Q0 6 -18 -1Z','lilac',3)+
    fill('M-12 -13L8 -21L12 -13L-17 -2Z','#fff0ae')+
    oval(0,-34,5,5,'lemon',2.6),-18)+
  glint(87,-12,8,'#ffa025')+glint(102,3,5,'#ff7392')

const glasses =
  line('M59 -1Q64 -5 69 -1','#338ebe',3)+
  mirror('<circle cx="47" r="13" fill="#cdf8ff" fill-opacity=".36" stroke="#299bcc" stroke-width="3.6"/>'+
    line('M38 -4Q40 -9 44 -9','#fff',2.9))
const shades =
  line('M59 0Q64 -5 69 0M28 -6H35M93 -6H100','#1f355b',4.2)+
  mirror(plate('M33 -5Q33 -9 37 -9H56Q61 -9 60 -4L58 5Q57 12 46 12Q36 12 35 6Z','charcoal',2.6)+
    line('M39 1L45 -5M45 4L54 -5','#a5cbff',2.5))
const tie =
  mirror(plate('M41 -5L64 0L51 11Z','paper',2.2))+
  plate('M60 1H68L72 14L64 20L56 14Z','coral',2.4)+
  tile(56,-6,16,10,4,'rose',2)
const book =
  mirror(plate('M64 3Q49 -5 30 -3L32 16Q53 16 64 23Z','mint',3)+
    plate('M64 -1Q54 -8 36 -8V10Q53 10 64 17Z','ice',1.6)+
    line('M42 -2L56 1M42 3L51 5','#79b3db',2))

export function accessory({crown,eyes,chin}:typeof characters[Character],outfit:BotAvatarOutfit){
  switch(outfit){
    case 'detective':return move(0,Math.max(37,crown),detective)
    case 'hard-hat':return move(0,Math.max(38,crown),helmet)
    case 'artist':return move(0,Math.max(36,crown),beret)
    case 'security':return move(0,Math.max(37,crown),cap)
    // The letter's face sits higher than the other faces. Its party hat
    // needs a shorter cone to clear both eyes and the circular crop.
    case 'party':return eyes<55
      ? move(14,36,'<g transform="scale(.76)">'+party+'</g>')
      : move(0,Math.min(eyes-14,Math.max(46,crown+3)),party)
    case 'scientist':return move(0,eyes,glasses)
    case 'night-shift':return move(0,eyes,shades)
    case 'tie':return move(0,chin,tie)
    case 'reviewer':return move(0,chin-2,book)
  }
}
