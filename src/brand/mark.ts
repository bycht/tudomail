import type {createKubaiIcon} from 'kubai-icons-react'

// Inline marks keep their original dimensions and paint the halo outside the box.
// Image files need room for the same halo inside the rasterized bounds.
export function mascotSvg(source:string,mode:'inline'|'file'='inline'){
  const start=source.search(/<g\b[^>]*\bid="mascot"/)
  if(start<0)throw new Error('Missing mascot layer in app-icon.svg')
  const art=source.slice(start,source.lastIndexOf('</svg>')).trimEnd()
    .replace(/(<g\b[^>]*\bid="app-glow"[^>]*)\sdisplay="none"/,'$1')
  let viewBox='100 100 816 816'
  if(mode==='file'){
    const scale=Number(art.match(/scale\(([\d.]+)\)/)?.[1]??1)
    const blur=Number(art.match(/id="glow-wide"[^>]*>\s*<feGaussianBlur stdDeviation="([\d.]+)"/)?.[1]??54)
    // The widest glow reaches 372 units from the center, plus three blur radii.
    const half=Math.max(540,Math.ceil((372+3*blur)*scale))
    viewBox=[508-half,508-half,2*half,2*half].join(' ')
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" id="tudo-mail-mascot" width="1024" height="1024" viewBox="${viewBox}" role="img" aria-label="Tudo Mail">
  ${art}
</svg>\n`
}

// Animate inner groups so the positions set in the SVG editor stay intact.
// Kubai replaces __K__ per instance, so a hidden sidebar cannot steal the
// header's gradients or shadow.
export function markData(source:string):Parameters<typeof createKubaiIcon>[1]{
  const viewBox=source.match(/viewBox="([^"]+)"/)?.[1]
  const markup=source.slice(source.indexOf('>',source.indexOf('<svg'))+1,source.lastIndexOf('</svg>'))
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/g,'')
    .replaceAll('id="','id="__K__-').replaceAll('url(#','url(#__K__-')
  return {
    name:'tudo-mail',tap:false,viewBox,markup,
    target:hover=>({peek:hover?1:0}),
    draw({peek}:{peek:number},{letter,halo,shade=halo,smile}){
      if(!peek){
        letter.removeAttribute('transform')
        shade?.removeAttribute('transform')
        smile.removeAttribute('transform')
        return
      }
      const lift=`translate(0 ${-88*peek})`
      letter.setAttribute('transform',lift)
      shade?.setAttribute('transform',lift)
      smile.setAttribute('transform',`translate(509.5 405) scale(${1+.15*peek} ${1+.18*peek}) translate(-509.5 -405)`)
    },
  }
}
