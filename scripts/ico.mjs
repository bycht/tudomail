// Shared by the offline editor and the desktop build. ICO stores 256 as 0.
export const iconSizes=[16,20,24,28,32,36,40,44,48,56,60,64,72,80,96,128,160,192,256]

export function encodeIcon(images){
  if(images.length!==iconSizes.length)throw new Error('Incomplete icon set')
  let offset=6+16*images.length
  const bytes=new Uint8Array(offset+images.reduce((total,png)=>total+png.length,0))
  const header=new DataView(bytes.buffer)
  header.setUint16(2,1,true)
  header.setUint16(4,images.length,true)
  images.forEach((png,i)=>{
    const entry=6+16*i
    bytes[entry]=bytes[entry+1]=iconSizes[i]&255
    header.setUint16(entry+4,1,true)
    header.setUint16(entry+6,32,true)
    header.setUint32(entry+8,png.length,true)
    header.setUint32(entry+12,offset,true)
    bytes.set(png,offset)
    offset+=png.length
  })
  return bytes
}
