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
    // Keep the existing limit on the application, with a separate budget for
    // the offline brand atlas. Each source sheet can only be counted once.
    const assets=path.join(root,'src/assets')
    const sheets=(await readdir(assets)).filter(file=>/^sender-logos-\d+\.webp$/.test(file))
    const sizes=await Promise.all(sheets.map(name=>stat(path.join(assets,name))))
    const atlas=sizes.reduce((total,file)=>total+file.size,0)
    if(atlas>3*1024*1024) throw Error('Unexpected size of the offline sender icons.')
    if(info.size-atlas>8*1024*1024) throw Error('Unexpected desktop bundle size. Check for duplicate dependencies.')
  },
  win:{
    icon:path.join(__dirname,'assets/icon.ico'),
    target:[{target:'nsis',arch:['x64']}],
    artifactName:'Tudo-Mail-Setup-${version}-x64.exe',
  },
  nsis:{
    oneClick:false,perMachine:false,allowElevation:false,
    allowToChangeInstallationDirectory:true,runAfterFinish:false,
    createStartMenuShortcut:true,createDesktopShortcut:true,shortcutName:productName,
    installerLanguages:['en_US','zh_CN','ja_JP'],multiLanguageInstaller:true,deleteAppDataOnUninstall:false,
    differentialPackage:false,
  },
}
