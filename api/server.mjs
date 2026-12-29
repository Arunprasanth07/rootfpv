import { createServer } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const products = JSON.parse(readFileSync(new URL('./products.json', import.meta.url)))
const byId = new Map(products.map(product => [product.id, product]))

// The local preview serves only these files. Compose gives this job to Nginx.
const assets = new Map([
  ['/index.html', 'text/html'], ['/style.css', 'text/css'],
  ['/shop.js', 'text/javascript'], ['/hero.png', 'image/png'],
  ['/flight.js', 'text/javascript'], ['/racing.js', 'text/javascript'], ['/flight.css', 'text/css'],
  ['/race.png', 'image/png'], ['/anatomy.png', 'image/png'],
  ['/future.png', 'image/png'], ['/history.png', 'image/png'],
  ['/vector.png', 'image/png'], ['/breeze.png', 'image/png'], ['/collection.png', 'image/png'],
  ['/products.png', 'image/png'], ['/mark.svg', 'image/svg+xml'],
  ['/kit.png', 'image/png'], ['/bench.png', 'image/png'],
  ['/workbench.js', 'text/javascript'], ['/model.js', 'text/javascript'],
  ['/workbench.css', 'text/css'], ['/vendor/three/three.module.min.js', 'text/javascript']
])

const shipping = {
  destinations: { AE: 'United Arab Emirates', IN: 'India' },
  methods: [
    { id: 'standard', name: 'Standard delivery', days: '4–7 business days', fee: 9, freeFrom: 100 },
    { id: 'express', name: 'Express delivery', days: '1–3 business days', fee: 19 },
    { id: 'pickup', name: 'Store pickup', days: 'Ready in 1 business day', fee: 0 }
  ]
}

function deliveryFor(selection, subtotal) {
  const method = shipping.methods.find(m => m.id === selection?.method)
  const country = selection?.country
  if (!method || typeof country !== 'string' || !Object.hasOwn(shipping.destinations, country)) return
  const fee = subtotal >= method.freeFrom ? 0 : method.fee
  return { country, method: method.id, fee }
}

function quote(items) {
  if (!Array.isArray(items) || !items.length || items.length > products.length) return
  const ids = new Set()
  let total = 0
  const lines = []
  for (const item of items) {
    const product = byId.get(item?.id)
    if (!product || ids.has(product.id) || !Number.isInteger(item.quantity)
        || item.quantity < 1 || item.quantity > 99) return
    ids.add(product.id)
    total += product.price * item.quantity
    lines.push({ id: product.id, price: product.price, quantity: item.quantity })
  }
  return { lines, total }
}

export function createShop(database, preview = false) {
  const db = new DatabaseSync(database)
  db.exec('CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, created TEXT, total INTEGER, items TEXT)')
  // Existing demo receipts remain readable after upgrading the shop.
  const columns = db.prepare('PRAGMA table_info(orders)').all()
  for (const name of ['delivery', 'requestKey']) {
    if (!columns.some(c => c.name === name)) db.exec('ALTER TABLE orders ADD COLUMN ' + name + ' TEXT')
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS order_requests ON orders(requestKey)')
  const insert = db.prepare('INSERT INTO orders (id, created, total, items, delivery, requestKey) VALUES (?, ?, ?, ?, ?, ?)')
  const receipt = db.prepare('SELECT id, created, total, items, delivery FROM orders WHERE id = ?')
  const previous = db.prepare('SELECT id, items, delivery FROM orders WHERE requestKey = ?')

  function readOrder(id) {
    const order = receipt.get(id)
    if (!order) return
    order.items = JSON.parse(order.items)
    if (order.delivery) order.delivery = JSON.parse(order.delivery)
    else delete order.delivery
    return order
  }

  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0]
    function send(status, value) {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(value))
    }
    try {
      if (req.method === 'GET') {
        if (path === '/api/health') {
          db.prepare('SELECT id FROM orders LIMIT 1').get()
          return send(200, { status: 'ok' })
        }
        if (path === '/api/products') return send(200, products)
        if (path === '/api/shipping') return send(200, shipping)
        if (path.startsWith('/api/orders/')) {
          const order = readOrder(path.slice('/api/orders/'.length))
          if (order) return send(200, order)
        }
        const file = path === '/' ? '/index.html' : path
        if (preview && assets.has(file)) {
          const content = readFileSync(new URL('../web' + file, import.meta.url))
          res.writeHead(200, { 'Content-Type': assets.get(file) })
          return res.end(content)
        }
      }
      if (path === '/api/orders' && req.method === 'POST') {
        if (req.headers['content-type']?.split(';')[0] !== 'application/json')
          return send(415, { error: 'Use application/json.' })
        let body = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          body += chunk
          if (Buffer.byteLength(body) > 8192) return send(413, { error: 'Order too large.' })
        }
        let input
        try { input = JSON.parse(body) } catch { return send(400, { error: 'Invalid JSON.' }) }
        const order = quote(input?.items)
        if (!order) return send(400, { error: 'Check your items and quantities.' })
        const delivery = deliveryFor(input.delivery, order.total)
        if (input.delivery !== undefined && !delivery) return send(400, { error: 'Check your delivery selection.' })
        const total = order.total + (delivery?.fee || 0)
        const lines = JSON.stringify(order.lines)
        const options = delivery ? JSON.stringify(delivery) : null
        const key = input.requestKey ?? null
        if (key !== null) {
          if (typeof key !== 'string' || !/^[a-f0-9]{32}$/.test(key)) return send(400, { error: 'Invalid request key.' })
          const prior = previous.get(key)
          if (prior) {
            if (prior.items !== lines || prior.delivery !== options) return send(409, { error: 'Order already submitted.' })
            return send(200, readOrder(prior.id))
          }
        }
        if (delivery && input.total !== total) return send(409, { error: 'Prices changed. Refresh to review your cart.' })
        const id = randomUUID()
        const created = new Date().toISOString()
        insert.run(id, created, total, lines, options, key)
        return send(201, readOrder(id))
      }
      send(404, { error: 'Not found.' })
    } catch (error) {
      console.error(error.message)
      send(500, { error: 'Shop unavailable.' })
    }
  })
  server.once('close', () => db.close())
  return server
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const directory = process.env.DATA_DIR || './data'
  mkdirSync(directory, { recursive: true })
  const preview = process.env.API_ONLY !== 'true'
  const port = Number(process.env.PORT || 8787)
  const server = createShop(directory + '/shop.db', preview)
  server.listen(port, preview ? '127.0.0.1' : '0.0.0.0', () => {
    console.log(preview ? 'Shop at http://127.0.0.1:' + port : 'API listening on ' + port)
  })
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close())
}
