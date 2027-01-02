// Small pictures for avatars, made from what the reader picked or what was drawn for them.
async function load(source:Blob|string){
  const url=typeof source==='string'?source:URL.createObjectURL(source)
  try{
    const img=new Image()
    img.src=url
    await img.decode()
    return img
  }finally{if(typeof source!=='string')URL.revokeObjectURL(url)}
}
const canvas=(size:number)=>{
  const el=document.createElement('canvas')
  el.width=el.height=size
  return {el,ctx:el.getContext('2d',{willReadFrequently:true})!}
}
/** The middle square, 256 pixels wide. */
export async function squareOf(file:Blob){
  const img=await load(file),side=Math.min(img.naturalWidth,img.naturalHeight)
  if(side<128)throw Error('small')
  const {el,ctx}=canvas(256)
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,0,0,256,256)
  const data=el.toDataURL('image/webp',.86)
  return data.startsWith('data:image/webp')?data:el.toDataURL('image/png')
}
/** A dark shape on a light ground becomes a stencil that any colour can shine through. */
export async function stencilOf(source:string){
  const img=await load(source),n=256,{ctx}=canvas(n)
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,n,n)
  const k=Math.min(n/img.naturalWidth,n/img.naturalHeight),w=img.naturalWidth*k,h=img.naturalHeight*k
  ctx.drawImage(img,(n-w)/2,(n-h)/2,w,h)
  const {data}=ctx.getImageData(0,0,n,n),ink=new Float32Array(n*n)
  const light=(i:number)=>(.299*data[i*4]+.587*data[i*4+1]+.114*data[i*4+2])/255
  // The corners tell which side is the ground.
  const ground=[0,n-1,n*(n-1),n*n-1].reduce((s,i)=>s+light(i),0)/4
  let x0=n,y0=n,x1=0,y1=0,sum=0
  for(let i=0;i<n*n;i++){
    const a=Math.min(1,Math.max(0,(Math.abs(light(i)-ground)-.18)/.34))
    ink[i]=a
    if(a>.3){const x=i%n,y=i/n|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);sum++}
  }
  // Nothing drawn, or the whole square is filled.
  if(sum<n*n*.01||sum>n*n*.9)throw Error('blank')
  const shape=canvas(n),pixels=shape.ctx.createImageData(n,n)
  for(let i=0;i<n*n;i++)pixels.data[i*4+3]=ink[i]*255
  shape.ctx.putImageData(pixels,0,0)
  const out=canvas(192),side=Math.max(x1-x0,y1-y0)+1,fit=136/side
  out.ctx.imageSmoothingQuality='high'
  out.ctx.drawImage(shape.el,x0,y0,x1-x0+1,y1-y0+1,96-(x1-x0+1)*fit/2,96-(y1-y0+1)*fit/2,(x1-x0+1)*fit,(y1-y0+1)*fit)
  return out.el.toDataURL('image/png')
}
