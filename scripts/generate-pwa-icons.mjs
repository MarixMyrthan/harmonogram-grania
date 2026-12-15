// Original purple calendar/gamepad artwork, matching the native app.
// No additional dependencies. The icon is opaque for Apple's Home Screen.
import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
const dir = new URL('../public/pwa-icons/', import.meta.url)
mkdirSync(dir, { recursive: true })
const purple = [109, 40, 217], dark = [76, 29, 149], white = [255, 255, 255]
const rounded = (x,y,x0,y0,x1,y1,r) =>
  Math.max(x0+r-x,0,x-(x1-r))**2 + Math.max(y0+r-y,0,y-(y1-r))**2 <= r*r
const disc = (x,y,cx,cy,r) => (x-cx)**2+(y-cy)**2 <= r*r
function pixel(x,y) {
  if (rounded(x,y,.23,.25,.77,.77,.065)) {
    if (y < .39) return [231,236,255]
    if (rounded(x,y,.32,.46,.68,.68,.07)) {
      if (rounded(x,y,.365,.535,.455,.565,.008) || rounded(x,y,.395,.505,.425,.595,.008) ||
          disc(x,y,.60,.535,.018) || disc(x,y,.64,.58,.018)) return white
      return purple
    }
    return white
  }
  if (rounded(x,y,.34,.18,.40,.32,.025) || rounded(x,y,.60,.18,.66,.32,.025)) return white
  return purple.map((c,i) => Math.round(c*(1-y)+dark[i]*y))
}
function chunk(type,data) {
  const name = Buffer.from(type), bytes = Buffer.concat([name,data])
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let i=0;i<8;i++) crc = (crc>>>1) ^ ((crc&1)?0xedb88320:0)
  }
  const header = Buffer.alloc(4), tail = Buffer.alloc(4)
  header.writeUInt32BE(data.length); tail.writeUInt32BE((crc^0xffffffff)>>>0)
  return Buffer.concat([header,bytes,tail])
}
for (const size of [180,192,512]) {
  const stride = 1+size*3, raw = Buffer.alloc(stride*size), header = Buffer.alloc(13)
  header.writeUInt32BE(size,0); header.writeUInt32BE(size,4); header[8]=8; header[9]=2
  for(let y=0;y<size;y++) for(let x=0;x<size;x++)
    raw.set(pixel((x+.5)/size,(y+.5)/size),y*stride+1+3*x)
  writeFileSync(new URL('icon-'+size+'.png',dir),Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),
    chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))
  ]))
}
