import {build} from 'esbuild'
import {mkdir,readFile,cp,writeFile,rm} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'

const require=createRequire(import.meta.url)
const pkg=JSON.parse(await readFile('package.json','utf8'))
// Electron 45 downloads its executable on first use. Resolve it for the packager too.
execFileSync(process.execPath,[require.resolve('electron/cli.js'),'--version'],{stdio:'inherit'})
const staging='output/desktop-app'
await rm(staging,{recursive:true,force:true})
await mkdir(staging,{recursive:true})
await build({
  entryPoints:['desktop/main.ts','desktop/preload.ts'],
  bundle:true,platform:'node',format:'cjs',target:'node24',external:['electron'],
  plugins:[{
    name:'electron-dkim-crypto',
    setup(build){
      build.onResolve({filter:/^node:crypto$/},({importer})=>{
        if(/[\\/]mailauth[\\/]dist[\\/]esm[\\/]dkim[\\/]dkim-verifier\.js$/.test(importer)){
          return {path:resolve('desktop/mail/dkimCrypto.ts')}
        }
      })
    },
  }],
  outdir:staging,outExtension:{'.js':'.cjs'},legalComments:'inline',minifyWhitespace:true,logLevel:'info'
})
await cp('dist',join(staging,'ui'),{recursive:true,filter:path=>!path.endsWith('sw.js')})
const {name,version,description,productName,author}=pkg
await writeFile(join(staging,'package.json'),JSON.stringify({name,version,description,productName,author,main:'main.cjs',private:true},null,2))
