import nodemailer from 'nodemailer'
import { decrypt, signValue } from '../crypto'
import { assertPublicHost } from '../publicUrl'
import { appBaseUrl } from '../http'
import { findSmtp } from '../store'

export async function sendOutreachMail(userId: string, brandId: string, message: { to: string, subject: string, body: string, recipientId: string }) {
  const footer = unsubscribeFooter(message.recipientId)
  const text = `${message.body}\n\n${footer.text}`
  const html = `<div>${escapeHtml(message.body).replaceAll('\n', '<br>')}</div><p style="color:#57534e;font-size:12px">${escapeHtml(footer.text)} <a href="${footer.url}">${footer.url}</a></p>`
  const smtp = await findSmtp(userId, brandId)
  if (smtp) {
    await assertPublicHost(smtp.host)
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: { user: smtp.username, pass: decrypt(smtp.passwordEnc) },
    })
    const sent = await transporter.sendMail({
      from: smtp.fromName ? `"${headerValue(smtp.fromName)}" <${headerValue(smtp.fromEmail)}>` : headerValue(smtp.fromEmail),
      to: headerValue(message.to),
      subject: headerValue(message.subject),
      text,
      html,
    })
    return sent.messageId
  }
  const config = useRuntimeConfig()
  if (!config.mailApiUrl || !config.mailApiKey) {
    throw new Error('Koppel SMTP of stel MAIL_API_URL en MAIL_API_KEY in')
  }
  const response = await fetch(config.mailApiUrl, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${config.mailApiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: 'marketing@localhost',
      to: [headerValue(message.to)],
      subject: headerValue(message.subject),
      text,
      html,
    }),
  })
  if (!response.ok) throw new Error(await response.text())
  const data = await response.json().catch(() => ({})) as { id?: string }
  return data.id || `api-${Date.now()}`
}

function unsubscribeFooter(recipientId: string) {
  const token = signValue(recipientId)
  const url = `${appBaseUrl()}/unsubscribe?id=${recipientId}&token=${token}`
  return {
    url,
    text: `Geen berichten meer ontvangen? Afmelden: ${url}`,
  }
}

function headerValue(value: string) {
  return value.replace(/[\r\n\0"]/g, '').trim().slice(0, 300)
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

export function unsubscribeToken(recipientId: string) {
  return signValue(recipientId)
}
