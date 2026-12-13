// Temporary read-only handoff for committing the registry-generated lockfile.
// Export only public npm package metadata; never output environment variables.
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const lock = JSON.parse(readFileSync('package-lock.json','utf8'))
for (const entry of Object.values(lock.packages)) {
  if (!entry.resolved) continue
  const url = new URL(entry.resolved)
  if (url.protocol !== 'https:' || url.hostname !== 'registry.npmjs.org' || url.username || url.password || url.search) {
    throw new Error('Unexpected non-public package source; lock export refused')
  }
}
for (const path of ['package.json','package-lock.json']) {
  const data = readFileSync(path)
  const encoded = data.toString('base64')
  const chunks = encoded.match(/.{1,1200}/g) || []
  console.log('LOCK-HANDOFF ' + path + ' sha256=' + createHash('sha256').update(data).digest('hex') + ' chunks=' + chunks.length)
  chunks.forEach((chunk,index) => console.log('LOCK-DATA ' + path + ' ' + index + ':' + chunk))
}
