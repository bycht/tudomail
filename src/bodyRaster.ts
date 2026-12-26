// Inspect only the container and the declared raster canvas. The browser
// handles decoding after the same checks for embedded and remote images.
export function rasterPixels(type:string,b:Uint8Array):number{
  if(b.length<30)return 0
  const view=new DataView(b.buffer,b.byteOffset,b.byteLength)
  const chars=(p:number,n:number)=>String.fromCharCode(...b.subarray(p,p+n))
  const area=(w:number,h:number)=>w<=8192&&h<=8192&&w*h<=16_000_000?w*h:0
  switch(type.toLowerCase()){
    case 'image/png':
      if(b.length<57||chars(0,16)!=='\x89PNG\r\n\x1a\n\0\0\0\rIHDR'||
        chars(b.length-12,12)!=='\0\0\0\0IEND\xaeB\x60\x82')return 0
      return area(view.getUint32(16),view.getUint32(20))
    case 'image/gif':
      if(!/^GIF8[79]a$/.test(chars(0,6))||b.at(-1)!==0x3b)return 0
      return area(view.getUint16(6,true),view.getUint16(8,true))
    case 'image/webp':{
      if(chars(0,4)!=='RIFF'||view.getUint32(4,true)!==b.length-8||chars(8,4)!=='WEBP')return 0
      const chunk=chars(12,4)
      if(chunk==='VP8X'){
        const uint24=(p:number)=>view.getUint16(p,true)+(b[p+2]<<16)
        return area(uint24(24)+1,uint24(27)+1)
      }
      if(chunk==='VP8L'&&b[20]===0x2f){
        const dims=view.getUint32(21,true)
        return area((dims&0x3fff)+1,((dims>>>14)&0x3fff)+1)
      }
      if(chunk==='VP8 '&&chars(23,3)==='\x9d\x01\x2a')return area(view.getUint16(26,true)&0x3fff,view.getUint16(28,true)&0x3fff)
      return 0
    }
    case 'image/jpeg':
      if(view.getUint16(0)!==0xffd8)return 0
      // Skip length-prefixed metadata until the first frame, before scan data.
      for(let p=2;p+9<=b.length&&b[p]===0xff;){
        if(b[p+1]===0xff){p++;continue}
        const marker=b[p+1],length=view.getUint16(p+2)
        if(length<2||p+2+length>b.length||marker===0xda||marker===0xd9)break
        if(marker>=0xc0&&marker<=0xc3){
          if(length<8)return 0
          for(let i=p+2+length;i+1<b.length;i++){
            if(b[i]===0xff&&b[i+1]===0xd9)return area(view.getUint16(p+7),view.getUint16(p+5))
          }
          break
        }
        p+=2+length
      }
  }
  return 0
}
