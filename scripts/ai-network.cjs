// Run with electron scripts/ai-network.cjs. No account, credentials or user messages.
const {app,session}=require('electron')
const {join}=require('node:path')
const {mkdirSync}=require('node:fs')
const dir=join(__dirname,'../output/ai-public-network')
mkdirSync(dir,{recursive:true})
app.setPath('userData',dir)
app.enableSandbox()
const endpoints=[
  'https://auth.openai.com/.well-known/openid-configuration',
  'https://auth.openai.com/.well-known/jwks.json',
  'https://api.openai.com/v1/models',
]
async function check(send,mode,url){
  const start=Date.now()
  const info={mode,url}
  try{
    const response=await send(url,{credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(9000)})
    info.status=response.status
    info.type=response.headers.get('content-type')?.split(';')[0]
    const body=await response.json().catch(()=>null)
    if(url===endpoints[0])info.ok=response.ok&&body?.jwks_uri===endpoints[1]
    if(url===endpoints[1])info.ok=response.ok&&!!body?.keys?.some(key=>key?.kty==='RSA')
    if(url===endpoints[2])info.ok=response.status===401&&!!body?.error
    if(body?.error?.code==='unsupported_country_region_territory')info.region=true
  }catch(error){info.error=error.cause?.code||error.name}
  console.log(JSON.stringify({...info,ms:Date.now()-start}))
  return info.ok
}
app.whenReady().then(async()=>{
  const network=session.fromPartition('ai-diagnostic',{cache:false})
  const checks=await Promise.all(endpoints.flatMap(url=>[
    check((url,init)=>network.fetch(url,init),'system',url),check(fetch,'node',url),
  ]))
  app.exit(checks.every((ok,i)=>i%2||ok)?0:1)
}).catch(()=>app.exit(2))
