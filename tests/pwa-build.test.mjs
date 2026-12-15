import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
const read = path => readFileSync(new URL('../dist/'+path,import.meta.url))
test('PWA manifest is scoped to the deployed site and linked in HTML', () => {
  const manifest=JSON.parse(read('manifest.webmanifest'))
  assert.equal(manifest.id,'./')
  assert.equal(manifest.start_url,'./')
  assert.equal(manifest.scope,'./')
  assert.equal(manifest.display,'standalone')
  const base=process.env.GITHUB_ACTIONS && process.env.GITHUB_REPOSITORY ? '/'+process.env.GITHUB_REPOSITORY.split('/')[1]+'/' : '/'
  const html=read('index.html').toString()
  assert.ok(html.includes('href="'+base+'manifest.webmanifest"'))
  assert.ok(html.includes('href="'+base+'pwa-icons/icon-180.png"'))
  assert.ok(!html.includes('%BASE_URL%'))
  assert.deepEqual(manifest.icons.map(i=>i.sizes),['192x192','512x512'])
})
test('all generated app icons are valid opaque PNG images of the required size', () => {
  for (const size of [180,192,512]) {
    const png=read('pwa-icons/icon-'+size+'.png')
    assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10])
    assert.equal(png.readUInt32BE(16),size)
    assert.equal(png.readUInt32BE(20),size)
    assert.equal(png[25],2)
    const idat=[]
    for(let i=8;i<png.length;) {
      const n=png.readUInt32BE(i)
      if(png.toString('ascii',i+4,i+8)==='IDAT') idat.push(png.subarray(i+8,i+8+n))
      i+=12+n
    }
    assert.equal(inflateSync(Buffer.concat(idat)).length,size*(1+3*size))
  }
})
