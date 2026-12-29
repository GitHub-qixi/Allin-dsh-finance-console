import nodemailer from 'nodemailer'
import { isEmail } from '../shared/followup.js'

// Only the Host operator can choose the SMTP server or sender. The UI never supplies
// connection options, file paths, headers, or arbitrary message recipients.
export function createMailer(env = process.env, createTransport = nodemailer.createTransport) {
  const { FINANCE_SMTP_HOST: host, FINANCE_SMTP_USER: user, FINANCE_SMTP_PASS: pass } = env
  const port = Number(env.FINANCE_SMTP_PORT || '465')
  const from = env.FINANCE_SMTP_FROM || user
  const missing = [
    !host?.trim() && 'FINANCE_SMTP_HOST', !user?.trim() && 'FINANCE_SMTP_USER',
    !pass && 'FINANCE_SMTP_PASS', (user || from) && !isEmail(from) && 'FINANCE_SMTP_FROM',
    (!Number.isInteger(port) || port<=0 || port>65535) && 'FINANCE_SMTP_PORT',
  ].filter(Boolean)
  const configured = missing.length===0
  const transport = configured && createTransport({
    host, port, secure: port === 465, requireTLS: true, auth: { user, pass },
    connectionTimeout: 12000, greetingTimeout: 10000, socketTimeout: 20000, dnsTimeout: 10000,
    disableFileAccess: true, disableUrlAccess: true,
  })
  return {
    configured, missing,
    async verify() {
      if (!configured) return false
      try { return await transport.verify() } catch { return false }
    },
    async send(address, message, id) {
      if (!configured) return { status: 'failed', detail: '未配置发信服务' }
      if (!isEmail(address)) return { status: 'failed', detail: '邮箱格式有误' }
      try {
        const result = await transport.sendMail({
          from: { address: from }, to: { address }, subject: message.subject, text: message.text,
          messageId: '<' + id + '@' + from.split('@')[1] + '>',
        })
        if (result.accepted?.length === 1) return { status: 'sent', detail: '' }
        return { status: 'failed', detail: '邮件服务器拒收' }
      } catch (error) {
        // Do not leak relay errors (addresses, server names or secrets) to logs or the UI.
        if (error.code === 'EAUTH') return { status: 'failed', detail: '发信认证失败，请检查授权码' }
        if (error.responseCode >= 400 || ['EENVELOPE', 'EDNS', 'ETLS', 'ECONNECTION'].includes(error.code)
          || error.command === 'CONN') return { status: 'failed', detail: '邮件服务器未受理，请检查发信配置及收件人' }
        return { status: 'unknown', detail: '发送结果未知，核对发件记录后再恢复跟进' }
      }
    },
  }
}
