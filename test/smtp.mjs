// Standalone integration test. The certificate and SMTP server exist only on loopback.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer as createTcpServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer, createSecureContext, setDefaultCACertificates, TLSSocket } from 'node:tls'
import { createMailer } from '../host/mailer.js'
import { createDesk } from '../host/followup.js'
import { inspectionPreview } from '../shared/followup.js'

const dir = mkdtempSync(join(tmpdir(), 'finance-mail-'))
const key = join(dir,'loopback.key')
const cert = join(dir,'loopback.pem')
const received = []
const connections = new Set()
const gitOpenSSL = process.platform === 'win32' && join(process.env.ProgramFiles || 'C:\\Program Files','Git','usr','bin','openssl.exe')
let server, submission, desk
try {
  execFileSync(process.env.OPENSSL || (gitOpenSSL && existsSync(gitOpenSSL) ? gitOpenSSL : 'openssl'), [
    'req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost',
    '-addext','subjectAltName=DNS:localhost,IP:127.0.0.1','-keyout',key,'-out',cert,
  ], { stdio:'ignore', windowsHide:true })
  setDefaultCACertificates([readFileSync(cert,'utf8')])
  const credentials = { key:readFileSync(key),cert:readFileSync(cert) }
  const secureContext = createSecureContext(credentials)
  let refuse='', upgrades=0
  function serve(stream, upgraded=false) {
    connections.add(stream)
    stream.on('close',() => connections.delete(stream))
    const send = line => stream.write(line + '\r\n')
    if (!upgraded) send('220 localhost ready')
    let buffer = '', rcpt, message
    function read(chunk) {
      buffer += chunk
      let end
      while ((end=buffer.indexOf('\r\n')) !== -1) {
        const line = buffer.slice(0,end)
        buffer = buffer.slice(end+2)
        if (!stream.encrypted) {
          if (line.startsWith('EHLO ')) send('250-hello\r\n250 STARTTLS')
          else if (line === 'STARTTLS') {
            if (refuse === 'upgrade') { send('454 TLS unavailable'); continue }
            stream.off('data',read)
            send('220 Ready for TLS')
            upgrades++
            serve(new TLSSocket(stream,{isServer:true,secureContext}),true)
            return
          } else if (line === 'QUIT') stream.end('221 bye\r\n')
          else assert.fail('Unexpected cleartext command before TLS')
        } else if (message !== undefined) {
          if (line !== '.') { message += line+'\r\n'; continue }
          received.push({ rcpt,message })
          message = undefined
          send('250 2.0.0 OK')
        } else if (line.startsWith('EHLO ')) send('250-hello\r\n250 AUTH PLAIN')
        else if (line.startsWith('AUTH PLAIN ')) send(refuse === 'auth' ? '535 private-test-diagnostic' : '235 2.7.0 OK')
        else if (line.startsWith('MAIL FROM:')) send('250 OK')
        else if (line.startsWith('RCPT TO:')) { rcpt=line; send(refuse === 'rcpt' ? '550 private-test-diagnostic' : '250 OK') }
        else if (line === 'DATA') { message=''; send('354 start input') }
        else if (line === 'QUIT') { send('221 bye'); stream.end() }
        else send('500 unexpected')
      }
    }
    stream.on('data',read)
  }
  server=createServer(credentials, stream=>serve(stream))
  submission=createTcpServer(stream=>serve(stream))
  for (const listener of [server,submission]) {
    await new Promise((resolve,reject)=>listener.on('error',reject).listen(0,'127.0.0.1',resolve))
  }
  // The real transport uses the same modes as ports 465/587, redirected to loopback.
  const { default:nodemailer } = await import('nodemailer')
  const mailer=(port,listener)=>createMailer({
    FINANCE_SMTP_HOST:'127.0.0.1', FINANCE_SMTP_PORT:port,
    FINANCE_SMTP_USER:'sender@example.invalid', FINANCE_SMTP_PASS:'local-test-only',
  }, options => {
    assert.equal(options.secure,port==='465')
    assert.equal(options.requireTLS,true)
    assert.equal(options.disableFileAccess,true)
    assert.equal(options.disableUrlAccess,true)
    return nodemailer.createTransport({ ...options, port:listener.address().port })
  })
  const relay=mailer('465',server)
  assert.ok(relay.configured)
  assert.equal(await relay.verify(),true,'SMTP connection and authentication')
  assert.equal(received.length,0)
  desk=createDesk(':memory:',relay,()=>new Date('2027-01-01T03:00:00Z'))
  const { id } = await desk.command('saveCustomer',{ name:'测试企业',email:'client@example.invalid',ownerEmail:'owner@example.invalid' })
  await desk.command('savePlan',{ customerId:id,customerRev:1,type:'materials',title:'收票提醒',
    target:'both',due:'2027-01-03',interval:1,lead:2,confirmed:true })
  await desk.tick()
  await desk.command('inspect',{...inspectionPreview(desk.snapshot()),confirmed:true})
  assert.deepEqual(desk.snapshot().history.map(r=>r.status),['sent','sent'])
  assert.equal(received.length,2)
  assert.match(received[0].rcpt,/client@example.invalid/)
  assert.match(received[1].rcpt,/owner@example.invalid/)
  assert.doesNotMatch(received[0].message,/owner@example.invalid/)
  assert.doesNotMatch(received[1].message,/client@example.invalid/)
  assert.match(received[0].message,/Content-Type: text\/plain/i)
  assert.equal(await desk.command('sendLetter',{id,rev:1,requestId:'qa-single-20270101',subject:'单封邮件',text:'本地回环验收',confirmed:true}),'sent')
  assert.equal(received.length,3)
  assert.match(received[2].rcpt,/client@example.invalid/)
  assert.doesNotMatch(received[2].message,/owner@example.invalid/)
  const startTls=mailer('587',submission)
  const sendTest=()=>startTls.send('demo@example.invalid',{subject:'本地测试',text:'仅在本机接收'},'local-check')
  assert.equal(await startTls.verify(),true)
  assert.equal((await sendTest()).status,'sent')
  assert.equal(upgrades,2)
  assert.equal(received.length,4)
  assert.match(received[3].rcpt,/demo@example.invalid/)
  for (refuse of ['auth','rcpt','upgrade']) {
    if (refuse!=='rcpt') assert.equal(await startTls.verify(),false)
    const result=await sendTest()
    assert.equal(result.status,'failed',refuse)
    assert.doesNotMatch(result.detail,/private-test-diagnostic|example.invalid|local-test-only/)
    assert.equal(received.length,4)
  }
  console.log('SMTP TLS and STARTTLS, authentication, one-off customer letter, two isolated deliveries, same-day deduplication and refusals passed.')
} finally {
  await desk?.close()
  for (const stream of connections) stream.destroy()
  server?.close()
  submission?.close()
  rmSync(dir,{recursive:true,force:true})
}
