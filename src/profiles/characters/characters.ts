import { cheeks, dot, face, fill, glint, line, mirror, move, navy, oval, plate, tile } from './paint.ts'

// The three anchors are independent. A hat rests between the ears, glasses
// follow the eyes, and the book or tie can overlap the lower edge.
function portrait(crown:number,eyes:number,chin:number,art:string){
  return {crown,eyes,chin,art}
}

export const characters = {
  // A letter peeking over the familiar Tudo Mail envelope.
  mail: portrait(34,50,89,
    plate('M18 57Q18 52 23 49L56 29Q64 24 72 29L105 49Q110 52 110 57V87Q110 100 97 100H31Q18 100 18 87Z','blue')+
    tile(26,25,76,65,12,'paper')+
    face(50)+cheeks(50,'#ffb0ad')+
    plate('M18 58Q18 55 21 56L56 72Q64 76 72 72L107 56Q110 55 110 58V88Q110 100 98 100H30Q18 100 18 88Z','blue',0)+
    line('M20 56L56 72Q64 76 72 72L108 56','#ffffff',2.2)),

  tabby: portrait(38,64,94,
    plate('M25 54L27 26Q28 15 37 22L53 34Q64 32 75 34L91 22Q100 15 101 26L103 54C123 83 98 105 64 105S5 83 25 54Z','orange')+
    mirror(fill('M34 43L35 31Q35 29 37 31L45 38Z','#ff896d'))+
    line('M64 35V44M51 37L52 42M77 37L76 42','#e98940',5)+
    fill('M21 73Q47 75 58 64Q64 59 70 64Q81 75 107 73C105 91 84 99 64 99S23 91 21 73','#fff4db')+
    face(64,'kitten')+cheeks(64)),

  bot: portrait(38,64,92,
    line('M64 39V23','#5973d9',6)+oval(64,20,6.4,6.4,'lemon',3)+
    tile(11,52,106,30,10,'sky')+
    tile(21,34,86,65,20,'blue')+
    tile(29,42,70,45,14,'paper',0)+
    face(64,'smile','#3155b9')+
    mirror(line('M35 67V62','#b2d0ff',3.5))),

  penguin: portrait(31,60,95,
    oval(64,63,43,45,'ink')+
    fill('M26 71C26 47 39 33 52 40Q64 47 76 40C89 33 102 47 102 71C102 90 87 102 64 102C41 102 26 90 26 71','#f4faff')+
    face(60,'beak')+cheeks(60)+
    plate('M36 92Q64 101 92 92L94 101Q64 113 34 101Z','coral',2.4)+
    plate('M78 99L89 96L94 108L83 112Z','coral',2)),

  sprout: portrait(50,74,96,
    line('M64 49Q64 36 71 27','#33af78',5)+
    plate('M62 39Q36 42 33 21Q59 15 62 39Z','leaf',3.3)+
    plate('M66 33Q65 10 94 13Q92 36 66 33Z','mint',3.3)+
    plate('M24 51H104L96 94Q94 105 83 105H45Q34 105 32 94Z','orange')+
    tile(20,41,88,15,7,'toast',3.4)+
    face(74,'happy')+cheeks(74,'#ff8267')),

  cloud: portrait(44,70,89,
    move(85,41,oval(0,0,21,21,'lemon',3.5))+
    plate('M34 96C8 96 5 61 27 56C30 26 73 20 85 49C119 43 127 96 94 96Z','sky')+
    fill('M26 66Q45 66 50 48Q57 60 71 56Q84 69 102 65Q117 91 90 91H36Q16 91 26 66','#f4fbff')+
    face(70,'joy')+cheeks(70)),

  pup: portrait(35,61,94,
    plate('M21 71C21 42 37 25 64 25S107 42 107 71C107 95 88 104 64 104S21 95 21 71Z','toast')+
    mirror(plate('M42 32C30 19 22 26 15 48C9 67 15 74 27 70Q34 68 36 56Z','caramel',3.4))+
    dot(64,73,21,17,'#fff8eb')+
    face(61,'snout')+cheeks(61)),

  ghost: portrait(33,60,95,
    plate('M24 63C24 7 104 7 104 63V94Q104 111 90 104L81 99Q77 97 73 101Q64 111 55 101Q51 97 47 99L38 104Q24 111 24 94Z','lilac')+
    face(60,'happy','#472c8a')+cheeks(60,'#ffb2cd')+
    glint(35,43,5)+glint(88,85,7)),

  frog: portrait(40,57,91,
    plate('M21 62Q15 32 37 28Q52 24 60 38H68Q76 24 91 28Q113 32 107 62C121 84 99 103 64 103C29 103 7 84 21 62Z','leaf')+
    mirror(dot(47,56,13,15,'#f8fff1'))+
    fill('M32 88Q64 68 96 88Q84 98 64 98T32 88','#efffd5')+
    face(57,'smile')+cheeks(61,'#ffae94')),

  bunny: portrait(44,68,96,
    mirror(move(43,40,oval(0,0,13,29,'pink',3.5)+dot(0,-2,5,17,'#ff9fbe'),-15))+
    plate('M22 76C22 50 41 39 64 39S106 50 106 76C106 96 87 105 64 105S22 96 22 76Z','pink')+
    fill('M25 78Q64 38 103 78Q98 101 64 101Q30 101 25 78','#fff7fb')+
    face(68,'bunny')+cheeks(68)),

  star: portrait(37,60,90,
    plate('M57 20Q64 8 71 20L83 41L105 45Q119 47 109 59L94 75L96 99Q98 111 85 106L64 96L43 106Q30 111 32 99L34 75L19 59Q9 47 23 45L45 41Z','lemon')+
    face(60,'wink','#7d4b17')+cheeks(60,'#ff9471')+
    glint(63,36,7)),

  otter: portrait(32,60,94,
    mirror(oval(34,38,13,12,'caramel',3.4))+
    oval(64,65,44,40,'caramel')+
    fill('M24 68Q40 40 64 53Q88 40 104 68C103 86 86 99 64 99S25 86 24 68','#ffeac5')+
    face(60,'snout','#482f36')+
    mirror(line('M30 76L40 73M32 82L40 79','#ca8455',2.7))),

  planet: portrait(38,57,88,
    oval(64,63,38,39,'iris')+
    fill('M36 39Q57 39 78 29Q91 36 93 43Q61 55 30 48Z','#c7c8ff')+
    plate('M25 69C0 84 9 98 42 93C78 88 127 66 117 49Q114 43 103 44L105 53C117 57 65 80 29 81Q18 81 25 76Z','lemon',2.6)+
    face(57,'smile','#1d327b')+glint(27,35,6,'#9370ee')+glint(101,87,4,'#9370ee')),

  whale: portrait(42,65,89,
    plate('M19 77C18 49 33 33 58 33Q98 33 99 74Q103 72 103 60Q120 60 114 78Q106 99 62 99C37 99 20 91 19 77Z','lagoon')+
    fill('M24 80Q62 88 94 79Q88 94 60 94Q33 94 24 80','#e5fbff')+
    plate('M55 25Q45 25 43 20C42 13 49 13 52 18ZM63 25Q74 25 76 18C77 10 67 11 65 18Z','sky',2.5)+
    face(65,'wink')+cheeks(65)),

  berry: portrait(40,62,91,
    plate('M23 61Q20 32 64 32Q108 32 105 61C102 88 78 109 64 109S26 88 23 61Z','rose')+
    plate('M64 27Q52 15 39 24L50 34L34 41Q47 48 57 42L64 51L71 42Q81 48 94 41L78 34L89 24Q76 15 64 27Z','mint',3.2)+
    mirror(line('M33 56V59M43 78L44 80M55 90L56 92','#ffebbb',3.8))+
    face(62,'happy','#742545')),

  panda: portrait(32,61,93,
    mirror(oval(34,34,15,14,'charcoal',3.5))+
    plate('M20 70C20 43 37 26 64 26S108 43 108 70C108 90 92 103 64 103S20 90 20 70Z','ice')+
    mirror(move(43,63,oval(0,0,12,16,'charcoal',0),32))+
    mirror(dot(47,61,4.5,6.5,'#fff'))+
    dot(64,69,5.5,4)+line('M58 76Q64 82 70 76',navy,3.5)+cheeks(73)),

  cocoa: portrait(43,66,91,move(4,0,
    tile(78,45,35,36,17,'toast')+tile(89,54,15,18,8,'caramel',0)+
    line('M52 27Q47 22 52 16M66 26Q61 21 66 14','#c98b5b',4.6)+
    plate('M21 43Q21 36 28 36H92Q99 36 99 43V61Q99 96 64 96H56Q21 96 21 61Z','toast')+
    oval(60,42,35,6,'caramel',2.2)+
    line('M37 41H60','#ffeacb',3)+
    tile(22,94,76,8,4,'orange',2.8))+face(66,'sleepy','#5f392d')+cheeks(66)),

  octopus: portrait(32,58,91,
    plate('M26 64C26 10 102 10 102 64V71Q102 77 110 84C121 96 102 107 90 94Q80 115 64 97Q48 115 38 94C26 107 7 96 18 84Q26 77 26 71Z','pink')+
    mirror(dot(47,58,4.7,7.1))+oval(64,69,8,8,'rose',2.6)+dot(64,69,3.7,3.7,'#a83260')+
    cheeks(58,'#ff8dab')+mirror(dot(34,85,3,3,'#fff2ff'))),

  chick: portrait(35,61,96,
    plate('M62 31Q47 24 50 17Q54 11 63 22Q73 10 77 18Q79 24 69 31Z','orange',3)+
    plate('M21 73Q21 28 64 28Q107 28 107 73Q107 105 64 105Q21 105 21 73Z','lemon')+
    face(61,'beak','#6a4325')+cheeks(61,'#ff966c')+
    fill('M31 89Q64 71 97 89Q91 100 64 100Q37 100 31 89','#fff6dc')),

  fox: portrait(38,62,94,
    plate('M23 62L21 25Q21 15 31 22L52 37Q64 34 76 37L97 22Q107 15 107 25L105 62L111 76Q112 82 104 85L73 103Q64 109 55 103L24 85Q16 82 17 76Z','coral')+
    mirror(fill('M30 50L29 31L45 41Z','#983e39'))+
    fill('M22 74Q39 67 56 72Q64 75 72 72Q89 67 106 74L107 80L70 100Q64 103 58 100L21 80Z','#fff5e6')+
    mirror(dot(47,62,4.65,7.1))+dot(64,74,7,5)+line('M59 82Q64 86 69 82',navy,3))
}

export type Character = keyof typeof characters
