import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createShop } from '../api/server.mjs'

async function start(t, path = ':memory:') {
  const server = createShop(path)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const close = () => new Promise(resolve => server.close(resolve))
  t.after(() => server.listening && close())
  const get = (route, options) => fetch('http://127.0.0.1:' + server.address().port + '/api/' + route, options)
  const post = body => get('orders', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body
  })
  return { get, post, close }
}

test('healthy shop with unique products and valid image coordinates', async t => {
  const { get } = await start(t)
  assert.deepEqual(await (await get('health')).json(), { status: 'ok' })
  const products = await (await get('products')).json()
  assert.equal(products.length, new Set(products.map(p => p.id)).size)
  assert.equal(products.length, 41)
  assert.equal(new Set(products.map(p => p.image)).size, products.length)
  assert.ok(products.every(p => Number.isInteger(p.image) && p.image >= 0 && p.image < 41 && Number.isInteger(p.price) && p.price > 0))
  for (const category of ['FPV drones', 'Commercial', 'Accessories', 'FPV parts'])
    assert.ok(products.some(p => p.category === category))
})

test('checkout validates delivery, calculates fees and replays retries only for the same order', async t => {
  const { post, get } = await start(t)
  const { destinations } = await (await get('shipping')).json()
  assert.deepEqual(Object.keys(destinations), ['AE', 'IN'])
  const payload = {
    items: [{ id: 'tri', quantity: 1 }],
    delivery: { country: 'AE', method: 'standard', fee: 0, email: 'ignored@example.com' },
    total: 21, requestKey: 'a'.repeat(32)
  }
  const send = changes => post(JSON.stringify({ ...payload, ...changes }))
  assert.equal((await send({ total: 12 })).status, 409)
  assert.equal((await send({ delivery: { country: 'AE', method: 'unknown' } })).status, 400)
  assert.equal((await send({ delivery: { country: 'XX', method: 'pickup' } })).status, 400)
  assert.equal((await send({ requestKey: 'bad' })).status, 400)
  const response = await send()
  assert.equal(response.status, 201)
  const order = await response.json()
  assert.deepEqual(order.delivery, { country: 'AE', method: 'standard', fee: 9 })
  assert.equal(order.total, 21)
  assert.ok(!('requestKey' in order))
  assert.deepEqual(await (await send()).json(), order)
  assert.deepEqual(await (await get('orders/' + order.id)).json(), order)
  assert.equal((await send({ items: [{ id: 'tri', quantity: 2 }], total: 33 })).status, 409)
  for (const [method, fee] of [['standard', 0], ['express', 19], ['pickup', 0]]) {
    const result = await send({ requestKey: undefined, items: [{ id: 'launch', quantity: 1 }],
      delivery: { country: 'IN', method }, total: 239 + fee })
    assert.equal(result.status, 201)
    assert.equal((await result.json()).delivery.fee, fee)
  }
})

test('bad orders are rejected', async t => {
  const { post, get } = await start(t)
  const item = { id: 'atlas', quantity: 1 }
  for (const items of [[], [null], [item, item], [{ id: 'missing', quantity: 1 }],
    ...[0, 100, -1, 0.5, '3'].map(quantity => [{ ...item, quantity }])]) {
    assert.equal((await post(JSON.stringify({ items }))).status, 400)
  }
  assert.equal((await post('{')).status, 400)
  assert.equal((await post('x'.repeat(9000))).status, 413)
  assert.equal((await get('orders', { method: 'POST' })).status, 415)
  assert.equal((await get('orders/unknown')).status, 404)
})

test('server prices the cart and a receipt survives restart', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'drone-shop-'))
  const path = join(dir, 'test.db')
  try {
    const shop = await start(t, path)
    const items = [{ id: 'vector', quantity: 2, price: 0 }, { id: 'tri', quantity: 1 }]
    const res = await shop.post(JSON.stringify({ items, total: 1 }))
    assert.equal(res.status, 201)
    const order = await res.json()
    assert.equal(order.total, 910)
    await shop.close()
    const reopened = await start(t, path)
    assert.deepEqual(await (await reopened.get('orders/' + order.id)).json(), order)
    await reopened.close()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
