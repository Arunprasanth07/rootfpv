import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
import { runInNewContext } from 'node:vm'
import { createShop } from '../api/server.mjs'
import { createModel } from '../web/model.js'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const catalog = JSON.parse(read('api/products.json'))
const product = id => catalog.find(p => p.id === id)
const script = read('web/workbench.js') + '\n;bench'
const bench = runInNewContext(script)
const { newRun, advance } = runInNewContext(read('web/racing.js') + '\n;({ newRun, advance })')
const builds = ['racer', 'micro', 'hd']

test('shop navigation combines history and future under Timeline and opens Workbench', async () => {
  const nodes = new Map()
  function node(key) {
    if (!nodes.has(key)) nodes.set(key, {
      querySelector: node, querySelectorAll: () => [], classList: { toggle() {} },
      replaceChildren() {}, close() {}, setAttribute() {}, parentElement: {}, style: {}
    })
    return nodes.get(key)
  }
  node('#speed').valueAsNumber = 100
  node('#delay').valueAsNumber = 40
  const location = { hash: '#history/2016' }
  const listeners = {}
  const context = {
    location, history: { replaceState(_, __, hash) { location.hash = hash } },
    document: { getElementById: node, querySelector: node, querySelectorAll: () => [], addEventListener() {} },
    window: { addEventListener(name, handler) { listeners[name] = handler }, scrollTo() {} },
    AbortSignal, fetch: async url => ({ ok: true, json: () => url === '/api/products' ? catalog : {} })
  }
  const sources = ['racing', 'workbench', 'flight', 'shop'].map(name => read('web/' + name + '.js'))
  await runInNewContext(sources.join('\n;\n'), context)
  assert.match(node('navigation').innerHTML, /#workbench/)
  assert.match(node('navigation').innerHTML, /#timeline/)
  assert.doesNotMatch(node('navigation').innerHTML, /#history|#future/)
  assert.equal(location.hash, '#timeline/2016')
  assert.match(node('#era-content').innerHTML, /Dubai/)
  location.hash = '#future'
  listeners.hashchange()
  assert.equal(location.hash, '#timeline/future')
  assert.match(node('chapter').innerHTML, /#timeline\/future" aria-current="step"/)
  assert.equal(node('#distance').textContent, '1.11 m')
  location.hash = '#workbench'
  listeners.hashchange()
  assert.match(node('#selection').innerHTML, /Install frame/)
  assert.match(node('#model-label').textContent, /Preview/)
})

test('all build parts are sold individually or in sets at the same price as checkout', async t => {
  const server = createShop(':memory:')
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  for (const slot of Object.values(bench.specs)) {
    for (const id of Object.keys(slot)) assert.ok(product(id), id)
  }
  for (const key of builds) {
    const parts = bench.preset(key)
    assert.deepEqual(bench.normalize(parts), parts)
    const stats = bench.analyze(parts, product)
    assert.equal(stats.items.length, 9)
    assert.equal(stats.items.find(i => i.id === parts.motors).quantity, 4)
    const items = stats.items.map(({ id, quantity }) => ({ id, quantity }))
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/orders', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items, delivery: { method: 'pickup', country: 'AE' }, total: stats.total })
    })
    assert.equal(res.status, 201)
    assert.equal((await res.json()).total, stats.total)
  }
})

test('a swap releases conflicting parts and keeps compatible components', () => {
  const original = bench.preset('hd')
  const replace = swaps => bench.normalize({ ...original, ...swaps })
  assert.equal(replace({ camera: 'nano' }).vtx, undefined)
  assert.equal(replace({ motors: 'surge' }).esc, undefined)
  assert.equal(replace({ motors: 'surge', esc: 'boost' }).esc, 'boost')
  assert.deepEqual({ ...replace({ frame: 'swift' }) },
    { frame: 'swift', rx: 'dual', camera: 'prism', vtx: 'digital' })
  assert.deepEqual({ ...replace({ frame: 'toString' }) }, {})
  assert.equal(bench.analyze(replace({ fc: null }), product).complete, false)
})

test('mass and power change the simulated flight and the race speed limit', () => {
  const [race, micro, hd] = builds.map(key => bench.analyze(bench.preset(key), product))
  assert.equal(race.grams, 517)
  assert.ok(race.ratio > hd.ratio && hd.minutes > race.minutes)
  assert.ok(micro.grams < race.grams && micro.handling > race.handling)
  for (const stats of [race, micro, hd]) {
    const run = newRun(stats)
    advance(run, Array(12).fill([0, 4]), 0, 0, 30)
    assert.equal(run.hits, 12)
    assert.equal(run.speed, stats.maxSpeed)
  }
})

test('build from scratch, test throttle, launch, edit, undo, reload and add parts to cart', () => {
  const nodes = new Map()
  const host = {
    querySelector(key) {
      if (!nodes.has(key)) nodes.set(key, { parentElement: {}, offsetLeft: 0 })
      return nodes.get(key)
    }
  }
  let saved
  const context = {
    product, money: String, icon: () => '', photo: () => '', location: {},
    cart: new Map(), sync() {}, showCart() {},
    localStorage: { getItem: () => saved, setItem: (_, value) => { saved = value } }
  }
  const sim = runInNewContext(script, context)
  const dispose = sim.mount(host)
  const root = nodes.get('.bench')
  const click = dataset => root.onclick({ target: { closest: () => ({ dataset }) } })
  const power = valueAsNumber => root.oninput({ target: { id: 'power', valueAsNumber } })
  for (const id of Object.values(bench.preset('racer'))) {
    click({ pick: id })
    click({ tool: 'install' })
  }
  assert.match(nodes.get('#selection').innerHTML, /Test your quad/)
  power(25)
  power(0)
  assert.equal(sim.flightProfile(), null)
  power(65)
  assert.equal(sim.flightProfile(), null)
  power(0)
  assert.match(nodes.get('#selection').innerHTML, /Ready to race/)
  click({ tool: 'fly' })
  assert.equal(context.location.hash, 'racing/build')
  const key = sim.flightProfile().key
  click({ slot: 'battery' })
  click({ pick: 'enduro' })
  click({ tool: 'install' })
  assert.equal(sim.flightProfile(), null)
  click({ tool: 'undo' })
  assert.equal(sim.flightProfile().key, key)
  nodes.get('#bay').onchange({ target: { value: '1' } })
  assert.equal(sim.flightProfile(), null)
  nodes.get('#bay').onchange({ target: { value: '0' } })
  assert.equal(runInNewContext(script, { ...context }).flightProfile().key, key)
  click({ tool: 'cart' })
  assert.equal(context.cart.get('surge'), 4)
  assert.equal(context.cart.size, 9)
  dispose()
})

test('software renderer draws the model, exploded layers and top view without WebGL', t => {
  let faces = 0
  const ctx = {
    clearRect() { faces = 0 }, save() {}, restore() {}, translate() {}, scale() {},
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() { faces++ }, stroke() {}
  }
  const canvas = { getContext: type => type === '2d' ? ctx : null }
  const globals = {
    document: { createElement: () => canvas }, matchMedia: () => ({ matches: true }),
    ResizeObserver: class { observe() {} disconnect() {} }, cancelAnimationFrame() {}
  }
  Object.assign(globalThis, globals)
  t.after(() => { for (const key in globals) delete globalThis[key] })
  const model = createModel({ clientWidth: 680, clientHeight: 430, replaceChildren() {} }, () => {})
  model.update({ frame: 'frame' }, false, 0)
  const frameFaces = faces
  assert.ok(frameFaces > 0)
  for (const key of builds) {
    model.update(bench.preset(key), false, 0)
    assert.ok(faces > frameFaces)
    model.update(bench.preset(key), true, 0, 'motors')
    model.view('top')
    assert.ok(faces > frameFaces)
  }
  model.dispose()
})
