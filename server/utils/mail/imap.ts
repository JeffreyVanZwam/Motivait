import { ImapFlow } from 'imapflow'
import { decrypt } from '../crypto'
import { assertPublicHost } from '../publicUrl'
import { findSmtp } from '../store'

export type InboxItem = {
  uid: number
  from: string
  subject: string
  date: string | null
  text: string
}

export async function hasReply(userId: string, brandId: string, fromEmail: string) {
  const smtp = await findSmtp(userId, brandId)
  if (!smtp?.imapHost || !smtp.imapPort) return false
  const client = new ImapFlow({
    host: smtp.imapHost,
    port: smtp.imapPort,
    secure: smtp.imapSecure ?? true,
    auth: { user: smtp.username, pass: decrypt(smtp.passwordEnc) },
    logger: false,
  })
  try {
    await client.connect()
    const lock = await client.getMailboxLock('INBOX')
    try {
      const since = new Date(Date.now() - 1000 * 60 * 60 * 24 * 21)
      const matches = await client.search({ from: fromEmail, since })
      return Array.isArray(matches) && matches.length > 0
    }
    finally {
      lock.release()
    }
  }
  finally {
    await client.logout().catch(() => undefined)
  }
}

export async function listInbox(userId: string, brandId: string, limit = 15) {
  return withInbox(userId, brandId, async (client) => {
    const lock = await client.getMailboxLock('INBOX')
    try {
      const exists = client.mailbox && typeof client.mailbox === 'object' ? client.mailbox.exists : 0
      if (!exists) return []
      const start = Math.max(1, exists - Math.min(limit, 20) + 1)
      const items: InboxItem[] = []
      for await (const message of client.fetch(`${start}:*`, { envelope: true, source: true, uid: true })) {
        const from = message.envelope?.from?.[0]
        const source = message.source ? Buffer.from(message.source) : Buffer.alloc(0)
        items.push({
          uid: message.uid,
          from: from?.address || from?.name || '',
          subject: message.envelope?.subject || '',
          date: message.envelope?.date ? new Date(message.envelope.date).toISOString() : null,
          text: plainMail(source).slice(0, 700),
        })
      }
      return items.slice(-limit).reverse()
    }
    finally {
      lock.release()
    }
  })
}

export async function readInboxMessage(userId: string, brandId: string, uid: number) {
  return withInbox(userId, brandId, async (client) => {
    const lock = await client.getMailboxLock('INBOX')
    try {
      const message = await client.fetchOne(String(uid), { envelope: true, source: true, uid: true }, { uid: true })
      if (!message) return null
      const from = message.envelope?.from?.[0]
      return {
        uid: message.uid,
        from: from?.address || from?.name || '',
        subject: message.envelope?.subject || '',
        date: message.envelope?.date ? new Date(message.envelope.date).toISOString() : null,
        text: plainMail(message.source ? Buffer.from(message.source) : Buffer.alloc(0)).slice(0, 4000),
      }
    }
    finally {
      lock.release()
    }
  })
}

async function withInbox<T>(userId: string, brandId: string, run: (client: ImapFlow) => Promise<T>) {
  const smtp = await findSmtp(userId, brandId)
  if (!smtp?.imapHost || !smtp.imapPort) return null
  await assertPublicHost(smtp.imapHost)
  const client = new ImapFlow({
    host: smtp.imapHost,
    port: smtp.imapPort,
    secure: smtp.imapSecure ?? true,
    auth: { user: smtp.username, pass: decrypt(smtp.passwordEnc) },
    logger: false,
  })
  try {
    await client.connect()
    return await run(client)
  }
  finally {
    await client.logout().catch(() => undefined)
  }
}

function plainMail(bytes: Buffer) {
  return bytes.toString('utf8')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
