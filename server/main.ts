import { fileURLToPath } from 'node:url'
import { makeServer } from './serve.ts'

const port=5274
const server=await makeServer(fileURLToPath(new URL('../dist',import.meta.url)))
server.once('error',()=>{
  console.error('无法启动信风，请检查本机端口 5274 是否已被占用。')
  process.exitCode=1
})
server.listen(port,'127.0.0.1',()=>console.log(`信风已在本机启动   http://127.0.0.1:${port}/`))
