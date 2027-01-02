const path = require('node:path')
const {readdir,rm,stat} = require('node:fs/promises')
const root = path.resolve(__dirname,'..')
const {version} = require('electron/package.json')
const {productName} = require('../package.json')

module.exports = {
  appId:'app.breezemail.desktop',
  productName,
  copyright:productName,
  electronVersion:version,
  electronDist:path.join(root,'node_modules/electron/dist'),
  electronLanguages:['en-US','zh-CN','ja'],
  directories:{output:path.join(root,'output/win'),buildResources:path.join(__dirname,'assets')},
  asar:true,
  npmRebuild:false,
  files:['main.cjs','preload.cjs','package.json','ui/**/*','!**/node_modules{,/**/*}'],
  publish:null,
  async afterPack({appOutDir}) {
    const resources=path.join(appOutDir,'resources')
    await rm(path.join(resources,'default_app.asar'),{force:true})
    const info=await stat(path.join(resources,'app.asar'))
    // Keep the existing limit on the application, with separate budgets for the offline
    // brand atlas and the typeface. Each source file can only be counted once.
    const weigh=async(folder,pattern)=>{
      const files=(await readdir(folder)).filter(file=>pattern.test(file))
      return (await Promise.all(files.map(name=>stat(path.join(folder,name))))).reduce((total,file)=>total+file.size,0)
    }
    const atlas=await weigh(path.join(root,'src/assets'),/^sender-logos-\d+\.webp$/)
    const fonts=await weigh(path.join(root,'src/design/fonts'),/\.ttf$/)
    if(atlas>3*1024*1024) throw Error('Unexpected size of the offline sender icons.')
    if(fonts>17*1024*1024) throw Error('Unexpected size of the typeface.')
    if(info.size-atlas-fonts>8*1024*1024) throw Error('Unexpected desktop bundle size. Check for duplicate dependencies.')
  },
  win:{
    icon:path.join(__dirname,'assets/icon.ico'),
    target:[{target:'nsis',arch:['x64']}],
    artifactName:'Tako-Mail-Setup-${version}-x64.exe',
  },
  nsis:{
    oneClick:false,perMachine:false,allowElevation:false,
    allowToChangeInstallationDirectory:true,runAfterFinish:false,
    createStartMenuShortcut:true,createDesktopShortcut:true,shortcutName:productName,
    installerLanguages:['en_US','zh_CN','ja_JP'],multiLanguageInstaller:true,deleteAppDataOnUninstall:false,
    differentialPackage:false,
  },
}
