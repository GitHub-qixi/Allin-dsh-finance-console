// Standalone integration test. The certificate and SMTP server exist only on loopback.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer, setDefaultCACertificates } from 'node:tls'
import { createMailer } from '../host/mailer.js'
import { createDesk } from '../host/followup.js'
import { inspectionPreview } from '../shared/followup.js'

const dir = mkdtempSync(join(tmpdir(), 'finance-mail-'))
const key = join(dir,'loopback.key')
const cert = join(dir,'loopback.pem')
const received = []
const connections = new Set()
let server, desk
try {
  execFileSync(process.env.OPENSSL || 'openssl', [
    'req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost',
    '-addext','subjectAltName=DNS:localhost,IP:127.0.0.1','-keyout',key,'-out',cert,
  ], { stdio:'ignore', windowsHide:true })
  setDefaultCACertificates([readFileSync(cert,'utf8')])
  server = createServer({ key:readFileSync(key),cert:readFileSync(cert) }, stream => {
    connections.add(stream)
    stream.on('close',() => connections.delete(stream))
    stream.setEncoding('utf8')
    const send = line => stream.write(line + '\r\n')
    send('220 localhost ready')
    let buffer = '', rcpt, message
    stream.on('data', chunk => {
      buffer += chunk
      let end
      while ((end=buffer.indexOf('\r\n')) !== -1) {
        const line = buffer.slice(0,end)
        buffer = buffer.slice(end+2)
        if (message !== undefined) {
          if (line !== '.') { message += line+'\r\n'; continue }
          received.push({ rcpt,message })
          message = undefined
          send('250 2.0.0 OK')
        } else if (line.startsWith('EHLO ')) send('250-hello\r\n250 AUTH PLAIN')
        else if (line.startsWith('AUTH PLAIN ')) send('235 2.7.0 OK')
        else if (line.startsWith('MAIL FROM:')) send('250 OK')
        else if (line.startsWith('RCPT TO:')) { rcpt=line; send('250 OK') }
        else if (line === 'DATA') { message=''; send('354 start input') }
        else if (line === 'QUIT') { send('221 bye'); stream.end() }
        else send('500 unexpected')
      }
    })
  })
  await new Promise((resolve,reject)=>server.on('error',reject).listen(0,'127.0.0.1',resolve))
  // Use the ephemeral test port with the same implicit TLS settings as production 465.
  const { default:nodemailer } = await import('nodemailer')
  const relay=createMailer({
    FINANCE_SMTP_HOST:'127.0.0.1', FINANCE_SMTP_PORT:'465',
    FINANCE_SMTP_USER:'sender@example.invalid', FINANCE_SMTP_PASS:'local-test-only',
  }, options => {
    assert.equal(options.secure,true)
    assert.equal(options.requireTLS,true)
    assert.equal(options.disableFileAccess,true)
    assert.equal(options.disableUrlAccess,true)
    return nodemailer.createTransport({ ...options, port:server.address().port })
  })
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
  console.log('SMTP TLS, authentication, two isolated deliveries and same-day deduplication passed.')
} finally {
  await desk?.close()
  for (const stream of connections) stream.destroy()
  server?.close()
  rmSync(dir,{recursive:true,force:true})
}
