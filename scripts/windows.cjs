const {build,Platform,Arch}=require('electron-builder')
const {resolve}=require('node:path')
const config=require('../desktop/builder.cjs')

const target=process.argv.includes('--dir')?'dir':'nsis'
build({
  projectDir:resolve(__dirname,'../output/desktop-app'),
  targets:Platform.WINDOWS.createTarget([target],Arch.x64),
  config,
  publish:'never',
}).catch(error=>{console.error(error);process.exitCode=1})
