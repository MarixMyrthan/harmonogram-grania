// Trusted Node 24 server only. No endpoint, credentials or side effects at import.
import { connect } from 'node:http2'
import { createPrivateKey, sign } from 'node:crypto'
import { retrySeconds } from './transport.mjs'

const topic = 'pl.marixmyrthan.harmonogramgrania'
const categories = Object.freeze({chat:'Nowe powiadomienie czatu.', jackpot:'Nowe zdarzenie JACKPOT.', ideas:'Nowe powiadomienie o propozycjach.'})
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const deviceToken = /^(?:[0-9a-f]{2}){16,256}$/i

export function createProviderTokenSource({teamId,keyId,privateKey}) {
  if (!/^[A-Z0-9]{10}$/.test(teamId) || !/^[A-Z0-9]{10}$/.test(keyId)) throw Error('Invalid APNs key configuration')
  const key = createPrivateKey(privateKey)
  if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw Error('APNs requires a P-256 key')
  let cached = '', issued = 0
  return (now = Date.now()) => {
    const iat = Math.floor(now/1000)
    if (cached && iat >= issued && iat-issued < 45*60) return cached
    const enc = value => Buffer.from(JSON.stringify(value)).toString('base64url')
    const body = enc({alg:'ES256',kid:keyId})+'.'+enc({iss:teamId,iat})
    cached = body+'.'+sign('sha256',Buffer.from(body),{key,dsaEncoding:'ieee-p1363'}).toString('base64url')
    issued = iat
    return cached
  }
}

export function buildApnsRequest({token,category,eventId,expiresAt}, environment, providerToken, now=Date.now()) {
  if (!['sandbox','production'].includes(environment) || !deviceToken.test(token) ||
      !uuid.test(eventId) || !Object.hasOwn(categories,category) ||
      typeof providerToken !== 'string' || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(providerToken)) throw Error('Invalid APNs request')
  const expires = Math.floor(Math.min(Date.parse(expiresAt),now+600000)/1000)
  if (!Number.isFinite(expires) || expires <= Math.floor(now/1000)) return null
  return {
    origin: environment === 'sandbox' ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com',
    headers: {
      ':method':'POST', ':path':'/3/device/'+token,
      authorization:'bearer '+providerToken,
      'apns-topic':topic, 'apns-push-type':'alert', 'apns-priority':'10',
      'apns-expiration':String(expires), 'apns-collapse-id':eventId,
      'content-type':'application/json',
    },
    body: JSON.stringify({aps:{alert:{title:'Harmonogram grania',body:categories[category]}}, category,eventId}),
  }
}

// A bounded batch shares one TLS HTTP/2 session; no certificate verification bypass.
export function openApnsTransport(environment) {
  if (!['sandbox','production'].includes(environment)) throw Error('Explicit APNs environment required')
  const origin = environment === 'sandbox' ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com'
  const session = connect(origin)
  session.on('error',()=>{})
  const send = request => new Promise((resolve,reject)=>{
    if (request.origin !== origin || session.closed || session.destroyed) {reject(Error('APNs connection unavailable'));return}
    let stream
    try { stream = session.request(request.headers) } catch { reject(Error('APNs request unavailable'));return }
    let headers = {}, body = '', bytes = 0
    const timer = setTimeout(()=>{stream.destroy();reject(Error('APNs timeout'))},12000)
    const cleanup=()=>clearTimeout(timer)
    stream.on('response',value=>{headers=value})
    stream.on('data',chunk=>{
      bytes += chunk.length
      if(bytes>8192){stream.destroy();reject(Error('APNs response too large'));return}
      body+=chunk.toString()
    })
    stream.on('error',()=>{cleanup();reject(Error('APNs transport failure'))})
    stream.on('close',()=>{cleanup();reject(Error('APNs stream closed'))})
    stream.on('end',()=>{cleanup();resolve({status:Number(headers[':status']),retryAfter:headers['retry-after'],body})})
    stream.end(request.body)
  })
  return {send,close:()=>session.destroy()}
}
export async function sendIosPush(options,delivery,attempt,send,now=Date.now()) {
  const request = buildApnsRequest(delivery,options.environment,options.providerToken(now),now)
  if (!request) return {result:'cancelled'}
  let response
  try { response=await send(request) } catch {return {result:'retry',retrySeconds:retrySeconds(attempt)}}
  if(response.status===200) return {result:'sent'}
  let data={}
  try {data=JSON.parse(response.body||'{}')}catch{}
  // APNs timestamps are milliseconds. Never remove a registration renewed after invalidation.
  if(response.status===410 && data.reason==='Unregistered' && Number.isFinite(data.timestamp) && data.timestamp>0 && data.timestamp<=now) {
    return {result:'unregistered',invalidatedAt:new Date(data.timestamp).toISOString()}
  }
  if(response.status===429 || response.status>=500 || response.status===403 && data.reason==='ExpiredProviderToken') {
    return {result:'retry',retrySeconds:retrySeconds(attempt,response.retryAfter,now)}
  }
  return {result:'failed'}
}
export async function runIosPushBatch(admin,options,send) {
  if (!['sandbox','production'].includes(options.environment)) throw Error('Explicit APNs environment required')
  const {data:claims,error}=await admin.rpc('claim_ios_push',{p_limit:10})
  if(error||!Array.isArray(claims))throw Error('Cannot claim APNs deliveries')
  const totals={sent:0,retry:0,failed:0,cancelled:0,unregistered:0}
  for(const claim of claims){
    const args={p_delivery:claim.delivery_id,p_claim:claim.claim_id}
    const {data:rows,error:currentError}=await admin.rpc('current_ios_push',args)
    if(currentError)throw Error('Cannot verify current recipient')
    const row=rows?.[0]
    const outcome=row?await sendIosPush(options,{token:row.token,category:row.category,eventId:row.event_id,expiresAt:row.expires_at},claim.attempt,send):{result:'cancelled'}
    const {error:finishError}=await admin.rpc('finish_ios_push',{...args,p_result:outcome.result,p_retry_seconds:outcome.retrySeconds??60,p_sent_token:outcome.result==='unregistered'?row.token:null,p_invalidated_at:outcome.invalidatedAt??null})
    if(finishError)throw Error('Cannot finalize APNs delivery')
    totals[outcome.result]++
  }
  return totals
}
