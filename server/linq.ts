import express from 'express'
import type { DatabaseSync } from 'node:sqlite'
import { createLinq, type Respond } from './linqCore.ts'

export { configuredNumber } from './linqCore.ts'

/**
 * Mount at /api/linq BEFORE JSON/session middleware. Create a Linq V3 subscription:
 * target_url: https://<host>/api/linq/webhook?version=2026-02-03
 * subscribed_events: ["message.received"], phone_numbers: ["<LINQ_PHONE_NUMBER in E.164>"]
 * Set LINQ_WEBHOOK_SECRET to its whsec_ signing_secret and LINQ_API_KEY to a V3 token.
 * Set PUBLIC_URL to the public HTTPS origin to enable outbound photos.
 * Standard Webhooks: https://docs.linqapp.com/channel/imessage/guides/webhooks/
 */
export function linq(db: DatabaseSync, respond: Respond) {
  const api = express.Router()
  const handle = createLinq(db, respond)
  api.post(
    '/webhook',
    express.raw({ type: 'application/json', inflate: false }),
    async (req, res) => {
      const headers = new Headers()
      for (const name of ['webhook-id', 'webhook-timestamp', 'webhook-signature']) {
        const value = req.get(name)
        if (value) headers.set(name, value)
      }
      res.sendStatus(await handle(headers, req.body))
    },
  )
  return api
}
