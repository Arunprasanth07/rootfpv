import assert from 'node:assert/strict'

const base = process.env.SHOP_URL || 'http://127.0.0.1:8787'
async function request(path, options, status = 200) {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(8000), ...options })
  assert.equal(response.status, status, path)
  return response
}
assert.match(await (await request('/')).text(), /RootFPV/)
for (const asset of ['style.css', 'shop.js', 'flight.css', 'flight.js', 'racing.js',
  'workbench.js', 'workbench.css', 'model.js', 'vendor/three/three.module.min.js', 'kit.png', 'bench.png',
  'race.png', 'anatomy.png', 'history.png', 'future.png', 'hero.png',
  'vector.png', 'breeze.png', 'collection.png', 'products.png', 'mark.svg']) {
  const response = await request('/' + asset)
  assert.ok((await response.arrayBuffer()).byteLength > 100)
}
assert.equal((await (await request('/api/health')).json()).status, 'ok')
const catalog = await (await request('/api/products')).json()
assert.ok((await (await request('/api/shipping')).json()).methods.length > 0)
const drone = catalog.find(p => p.category === 'FPV drones')
const order = await (await request('/api/orders', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ items: [{ id: drone.id, quantity: 2 }],
    delivery: { method: 'pickup', country: 'IN' }, total: drone.price * 2 })
}, 201)).json()
assert.equal(order.total, drone.price * 2)
assert.deepEqual(await (await request('/api/orders/' + order.id)).json(), order)
console.log('Shop, assets, health, catalog, checkout and receipt passed.')
console.log(base + '/api/orders/' + order.id)
