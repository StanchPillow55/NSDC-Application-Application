import { defineConfig } from 'vite'
import { randomUUID, createHash } from 'node:crypto'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Local in-memory stand-in so `npm run dev` can exercise forms without Wrangler. */
function createLocalApiPlugin() {
  /** @type {{ newsletter: Set<string>, joins: object[], contacts: object[] }} */
  const store = {
    newsletter: new Set(),
    joins: [],
    contacts: [],
  }

  /**
   * @param {import('http').IncomingMessage} req
   */
  function readBody(req) {
    return new Promise((resolve, reject) => {
      const chunks = []
      req.on('data', (chunk) => chunks.push(chunk))
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
      req.on('error', reject)
    })
  }

  /**
   * @param {import('http').ServerResponse} res
   * @param {number} status
   * @param {object} body
   */
  function sendJson(res, status, body) {
    res.statusCode = status
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'no-store')
    res.end(JSON.stringify(body))
  }

  return {
    name: 'local-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/') || req.method !== 'POST') {
          next()
          return
        }

        try {
          const raw = await readBody(req)
          const data = raw ? JSON.parse(raw) : {}
          const email = String(data.email || '')
            .trim()
            .toLowerCase()

          if (req.url === '/api/newsletter') {
            if (!email || !EMAIL_PATTERN.test(email)) {
              sendJson(res, 400, { ok: false, error: 'Enter a valid email like your@email.com.' })
              return
            }
            store.newsletter.add(email)
            sendJson(res, 201, {
              ok: true,
              message: "You're subscribed. Watch your inbox for the next update.",
            })
            return
          }

          if (req.url === '/api/join') {
            const name = String(data.name || '').trim()
            if (!name || !email || !EMAIL_PATTERN.test(email)) {
              sendJson(res, 400, { ok: false, error: 'Name and a valid email are required.' })
              return
            }
            store.joins.push({
              id: randomUUID(),
              name,
              email,
              major: String(data.major || '').trim(),
              interest: String(data.interest || '').trim(),
            })
            sendJson(res, 201, {
              ok: true,
              message: 'Thanks! Officers will follow up within a few campus days.',
            })
            return
          }

          if (req.url === '/api/contact') {
            const name = String(data.name || '').trim()
            const message = String(data.message || '').trim()
            if (!name || !email || !EMAIL_PATTERN.test(email) || !message) {
              sendJson(res, 400, { ok: false, error: 'Name, valid email, and message are required.' })
              return
            }
            store.contacts.push({
              id: randomUUID(),
              name,
              email,
              message,
              ipHash: createHash('sha256').update('local').digest('hex'),
            })
            sendJson(res, 201, {
              ok: true,
              message: "Message received. We'll get back to you soon.",
            })
            return
          }

          sendJson(res, 404, { ok: false, error: 'Not found.' })
        } catch {
          sendJson(res, 400, { ok: false, error: 'Invalid JSON body.' })
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [createLocalApiPlugin()],
  server: {
    host: '0.0.0.0',
    port: 43125,
    strictPort: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 43125,
    strictPort: true,
  },
})
