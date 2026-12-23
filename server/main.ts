import { fileURLToPath } from 'node:url'
import { makeServer } from './serve.ts'

const port=5274
const server=await makeServer(fileURLToPath(new URL('../dist',import.meta.url)))
server.once('error',()=>{
  console.error('Could not start Breeze Mail. Check that port 5274 is available.')
  process.exitCode=1
})
server.listen(port,'127.0.0.1',()=>console.log(`Breeze Mail is ready at   http://127.0.0.1:${port}/`))
