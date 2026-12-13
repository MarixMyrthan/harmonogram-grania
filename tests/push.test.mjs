import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildAndroidMessage, retrySeconds, sendAndroidPush } from '../supabase/drafts/push-worker/transport.mjs'
import { runAndroidPushBatch } from '../supabase/drafts/push-worker/worker.mjs'

const options = { projectId: 'staging-harmonogram', accessToken: 'mock-access-token', title: 'Harmonogram' }
const delivery = { token: 'mock-device-token', category: 'jackpot',
  eventId: '12345678-1234-4234-8234-123456789abc', expiresAt: new Date(Date.now()+3600000).toISOString() }
test('neutral allowlisted message, limited TTL, private visibility', () => {
  const body = buildAndroidMessage({...delivery, note:'private data', name:'private name'}, options.title)
  assert.equal(body.message.android.ttl, '600s')
  assert.equal(body.message.android.notification.visibility, 'PRIVATE')
  assert.deepEqual(Object.keys(body.message.data).sort(), ['category','eventId'])
  assert.ok(!JSON.stringify(body).includes('private data'))
  assert.throws(() => buildAndroidMessage({...delivery, category:'__proto__'}, options.title))
  assert.equal(buildAndroidMessage({...delivery, expiresAt:'2000-01-01'}, options.title), null)
})
test('rate limiting honors Retry-After and starts at one minute', () => {
  assert.equal(retrySeconds(1,null,0,()=>0),60)
  assert.equal(retrySeconds(3,'500',0,()=>0),500)
  assert.equal(retrySeconds(1,'Thu, 01 Jan 1970 00:02:00 GMT',0,()=>0),120)
})
test('FCM request uses fixed endpoint and only server bearer token', async () => {
  const result = await sendAndroidPush(options,delivery,1,async (url,req)=>{
    assert.equal(url,'https://fcm.googleapis.com/v1/projects/staging-harmonogram/messages:send')
    assert.equal(req.headers.Authorization,'Bearer mock-access-token')
    assert.equal(req.redirect,'error')
    assert.equal(JSON.parse(req.body).message.token,delivery.token)
    return new Response('{}',{status:200})
  })
  assert.deepEqual(result,{result:'sent'})
})
test('only explicit FCM UNREGISTERED retires a token', async ()=>{
  const send = (status, data, headers) => sendAndroidPush(options,delivery,1,
    async ()=>new Response(JSON.stringify(data),{status,headers}))
  assert.equal((await send(404,{error:{details:[{'@type':'type.googleapis.com/google.firebase.fcm.v1.FcmError',errorCode:'UNREGISTERED'}]}})).result,'unregistered')
  for(const status of [400,401,403,404]) assert.equal((await send(status,{})).result,'failed')
  const retry = await send(429,{}, {'Retry-After':'120'})
  assert.equal(retry.result,'retry')
  assert.ok(retry.retrySeconds>=120)
  assert.equal((await send(503,{})).result,'retry')
  assert.equal((await sendAndroidPush(options,delivery,1,async()=>{throw Error('network')})).result,'retry')
})
test('worker rechecks recipient and never sends cancelled claim', async()=>{
  const finished = []
  const admin={rpc:async(name,args)=>{
    if(name==='claim_android_push') return {data:[{delivery_id:'gone',claim_id:'a',attempt:1},{delivery_id:'active',claim_id:'b',attempt:1}]}
    if(name==='current_android_push') return {data:args.p_delivery==='gone'?[]:[{token:delivery.token,category:delivery.category,event_id:delivery.eventId,expires_at:delivery.expiresAt}]}
    if(name==='finish_android_push'){finished.push(args);return {data:null}}
    throw Error('unexpected RPC')
  }}
  let calls=0
  const result=await runAndroidPushBatch(admin,options,async()=>{calls++;return new Response('{}')})
  assert.equal(calls,1)
  assert.equal(result.cancelled,1)
  assert.equal(result.sent,1)
  assert.deepEqual(finished.map(x=>x.p_result),['cancelled','sent'])
  assert.ok(finished.every(x=>x.p_sent_token===null))
})

import { readPushRegistration, emptyPushPreferences, wantsPush } from '../src/lib/pushPreferences.ts'
test('push preferences are opt-in and retain no token', () => {
  const prefs = emptyPushPreferences()
  assert.equal(wantsPush(prefs), false)
  const owner = '12345678-1234-4234-8234-123456789abc'
  const installationId = '12345678-1234-4234-8234-123456789abd'
  const raw = { owner, installationId, preferences: {...prefs,jackpot:true}, confirmedAt: 0, token:'not persisted' }
  const value = readPushRegistration(JSON.stringify(raw))
  assert.equal(wantsPush(value.preferences), true)
  assert.equal(value.confirmedAt, 0)
  assert.ok(!Object.hasOwn(value, 'token'))
  assert.equal(readPushRegistration(JSON.stringify({...raw,owner:'invalid'})),null)
  assert.equal(readPushRegistration(JSON.stringify({...raw,preferences:{...prefs,chat:'yes'}})),null)
})

import { generateKeyPairSync, verify } from 'node:crypto'
import { createProviderTokenSource, buildApnsRequest, sendIosPush, runIosPushBatch } from '../supabase/drafts/push-worker/apns.mjs'
const apnsNow = 1800000000000
const apnsDelivery = {token:'ab'.repeat(32),category:'chat',eventId:'12345678-1234-4234-8234-123456789abc',expiresAt:new Date(apnsNow+3600000).toISOString()}
const apnsOptions = {environment:'sandbox',providerToken:()=> 'header.payload.signature'}
test('APNs JWT uses ES256 with P1363 signature and cached token',()=>{
  const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
  const source=createProviderTokenSource({teamId:'ABCDEFGHIJ',keyId:'0123456789',privateKey:privateKey.export({format:'pem',type:'pkcs8'})})
  const jwt=source(apnsNow)
  const [header,payload,signature]=jwt.split('.')
  assert.deepEqual(JSON.parse(Buffer.from(header,'base64url')),{alg:'ES256',kid:'0123456789'})
  assert.equal(verify('sha256',Buffer.from(header+'.'+payload),{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(signature,'base64url')),true)
  assert.equal(source(apnsNow+60000),jwt)
  assert.notEqual(source(apnsNow+2700000),jwt)
})
test('APNs request fixes bundle, environment, expiration and neutral payload',()=>{
  const req=buildApnsRequest({...apnsDelivery,secret:'private'},'sandbox','a.b.c',apnsNow)
  assert.equal(req.origin,'https://api.sandbox.push.apple.com')
  assert.equal(req.headers['apns-topic'],'pl.marixmyrthan.harmonogramgrania')
  assert.equal(req.headers['apns-expiration'],String(apnsNow/1000+600))
  assert.equal(req.headers['apns-push-type'],'alert')
  assert.ok(!req.body.includes('private'))
  assert.throws(()=>buildApnsRequest(apnsDelivery,'unknown','a.b.c',apnsNow))
  assert.equal(buildApnsRequest({...apnsDelivery,expiresAt:'2000-01-01'},'production','a.b.c',apnsNow),null)
})
test('APNs only retires explicit timestamped Unregistered response',async()=>{
  const send=(status,body)=>sendIosPush(apnsOptions,apnsDelivery,1,async()=>({status,body:JSON.stringify(body)}),apnsNow)
  assert.equal((await send(200,{})).result,'sent')
  assert.deepEqual(await send(410,{reason:'Unregistered',timestamp:apnsNow-1000}),{result:'unregistered',invalidatedAt:new Date(apnsNow-1000).toISOString()})
  assert.equal((await send(410,{reason:'Unregistered'})).result,'failed')
  assert.equal((await send(400,{reason:'BadDeviceToken'})).result,'failed')
  assert.equal((await send(429,{})).result,'retry')
  assert.equal((await send(503,{})).result,'retry')
})
test('APNs worker cancels deliveries without an eligible recipient',async()=>{
  const calls=[]
  const admin={rpc:async(name,args)=>{
    calls.push([name,args])
    if(name==='claim_ios_push')return {data:[{delivery_id:'gone',claim_id:'a',attempt:1}]}
    if(name==='current_ios_push')return {data:[]}
    return {data:null}
  }}
  const result=await runIosPushBatch(admin,apnsOptions,async()=>{throw Error('unexpected send')})
  assert.equal(result.cancelled,1)
  assert.equal(calls.at(-1)[1].p_result,'cancelled')
})
