import assert from 'node:assert/strict'
import {readFileSync, writeFileSync} from 'node:fs'
import pkg from '../package.json' with {type:'json'}

const {version,productName}=pkg
assert.match(version,/^\d+\.\d+\.\d+$/)
const pending=new Map()
function update(file,transform){
  const path=new URL('../'+file,import.meta.url)
  const source=readFileSync(path,'utf8')
  const next=transform(source)
  if(next!==source)pending.set(path,next)
}

update('package-lock.json',source=>{
  const lock=JSON.parse(source)
  lock.version=lock.packages[''].version=version
  return JSON.stringify(lock,null,2)+'\n'
})
update('release/Quick start.txt',source=>{
  assert.match(source,/^Tako Mail \d+\.\d+\.\d+ · Windows\r?\n/)
  return source.replace(/^[^\r\n]+/,`${productName} ${version} · Windows`)
})
for(const file of ['README.md','README.zh-CN.md','docs/guide.md']){
  update(file,source=>{
    const link=/https:\/\/github\.com\/bycht\/tako-mail\/releases\/tag\/v\d+\.\d+\.\d+/g
    assert.ok(source.match(link),`Missing preview download in ${file}`)
    source=source.replace(link,`https://github.com/bycht/tako-mail/releases/tag/v${version}`)
    if(file==='docs/guide.md')return source
    const badge=/<a href="\.\/package\.json"><img [^>]+><\/a>/g
    assert.equal(source.match(badge)?.length,1,`Missing or duplicate version badge in ${file}`)
    return source.replace(badge,line=>{
      const number=/\d+\.\d+\.\d+/g
      assert.equal(line.match(number)?.length,2,`Check the badge URL and alt text in ${file}`)
      return line.replace(number,version)
    })
  })
}

for(const [path,content] of pending)writeFileSync(path,content)
console.log(`${productName} ${version} · ${pending.size} files updated`)
