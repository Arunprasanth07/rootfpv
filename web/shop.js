const $ = id => document.getElementById(id)
const dialog = document.querySelector('dialog')
const icon = name => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>'
const money = value => '$' + value.toLocaleString('en-US')
const feeLabel = fee => fee ? money(fee) : 'Free'
const slug = category => category.toLowerCase().replaceAll(' ', '-')
const categoryLink = category => '#shop/' + slug(category)
const all = 'All products'
const cart = new Map()
const favorites = new Set()
const orders = new Set()
const product = id => products.find(p => p.id === id)
const itemCount = () => [...cart.values()].reduce((sum, n) => sum + n, 0)
const subtotal = () => [...cart].reduce((sum, [id, n]) => sum + product(id).price * n, 0)
const validId = id => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)
const shopLink = '<a class="more" href="#shop">Continue shopping ' + icon('arrow') + '</a>'
const locations = { AE: 'Deira, Dubai', IN: 'Chennai, Tamil Nadu' }
let products = []
let categories = []
let shipping
let group = all
let busy = false
let lastOrder
let slide = 0
let currentRoute
let pendingRequest
const orderCache = new Map()

async function request(url, options = {}) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(10000) })
  if (!res.ok) throw new Error('Request failed', { cause: res.status })
  return res.json()
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem('rootfpv') || localStorage.getItem('rotorly') || '{}')
    cart.clear()
    favorites.clear()
    orders.clear()
    for (const id of saved.favorites || []) if (product(id)) favorites.add(id)
    for (const [id, n] of saved.cart || []) {
      if (product(id) && Number.isInteger(n) && n > 0 && n <= 99) cart.set(id, n)
    }
    for (const id of saved.orders || []) if (typeof id === 'string' && validId(id)) orders.add(id)
    pendingRequest = saved.pendingRequest
  } catch { /* Use in-memory state when storage is unavailable. */ }
  updateCounts()
}

function updateCounts() {
  $('count').textContent = itemCount()
  $('saved').classList.toggle('full', favorites.size > 0)
}

function sync() {
  updateCounts()
  try {
    localStorage.setItem('rootfpv', JSON.stringify({
      cart: [...cart], favorites: [...favorites], orders: [...orders], pendingRequest
    }))
  } catch { /* Continue in this tab. */ }
}

// Three photo sheets contain 16, 9 and 16 products respectively.
function photo(p) {
  const [sheet, size, offset] = p.image >= 25 ? ['kit', 4, 25] : p.image >= 16 ? ['extra', 3, 16] : ['', 4, 0]
  const cell = p.image - offset
  const x = (cell % size) * 100 / (size - 1)
  const y = Math.floor(cell / size) * 100 / (size - 1)
  return `<span class="photo ${sheet}" style="background-position:${x}% ${y}%"></span>`
}

const slides = [
  ['race', 'First person view', 'Drone', 'Racing', 'Fly through 12 gates in a first-person time trial.'],
  ['vector', 'Freestyle series', 'Vector 5', 'FPV', '5-inch freestyle quadcopter · 6S power'],
  ['breeze', 'Micro series', 'Breeze', '65', '65 mm brushless whoop · Built for indoor racing'],
  ['aero', 'Camera series', 'Aero X1', 'Pro', '5.1K HDR video · 46 minutes of flight time']
]

function feature(index) {
  slide = (index + slides.length) % slides.length
  const [id, label, name, model, copy] = slides[slide]
  document.querySelector('.hero').dataset.id = id
  const action = id === 'race'
    ? `<a class="primary" href="#racing">${icon('play')} Start racing</a>
       <a class="gear" href="#shop">Shop gear ${icon('arrow')}</a>`
    : `<button class="primary" data-detail="${id}">Shop now ${icon('arrow')}</button>
       <strong>${money(product(id).price)}</strong>`
  $('slide').innerHTML = `<div class="eyebrow">${label}</div>
    <h1><span>${name}</span> <em>${model}</em></h1>
    <p>${copy}</p>
    <div class="offer">${action}</div>`
  $('slides').innerHTML = slides.map(([id], i) =>
    `<button aria-label="Show ${product(id)?.name || 'drone racing'}" aria-pressed="${i === slide}" data-slide="${i}"></button>`).join('')
}

function navigation() {
  $('navigation').innerHTML = `<a href="#home">Home</a>
    <a href="#racing">Racing</a><a href="#lab">Drone Lab</a>
    <a href="#workbench">Workbench</a><a href="#timeline">Timeline</a>
    <details><summary>Shop ${icon('down')}</summary><div>
      <a href="#shop">All products</a><a href="#new">New arrivals</a>
      ${categories.map(c => `<a href="${categoryLink(c)}">${c}</a>`).join('')}
    </div></details>`
  const tiles = [
    ['vector', 'FPV Drones'], ['launch', 'FPV Kits'], ['link', 'Radio Controllers'],
    ['vista', 'Goggles'], ['pulse', 'Batteries'], ['motor', 'FPV Parts']
  ]
  $('categories').innerHTML = tiles.map(([id, label]) =>
    `<a href="${categoryLink(product(id).category)}">${photo(product(id))}<span>${label}</span></a>`).join('')
}

function closeMenus(keep) {
  document.querySelectorAll('nav details[open]').forEach(el => {
    if (el !== keep) el.open = false
  })
  if (!keep) $('menu-toggle').setAttribute('aria-expanded', false)
}

function card(p) {
  const badge = p.badge ? `<span class="badge ${p.badge === 'New' ? 'new' : ''}">${p.badge}</span>` : ''
  return `<article>
    <button class="picture" data-detail="${p.id}" aria-label="View ${p.name}">${photo(p)}</button>
    ${badge}
    <button class="like" data-like="${p.id}" aria-label="Save ${p.name}" aria-pressed="${favorites.has(p.id)}">${icon('heart')}</button>
    <div class="info">
      <span class="category">${p.category}</span>
      <h3><button data-detail="${p.id}">${p.name}</button></h3>
      <p>${p.specs.slice(0, 2).join(' · ')}</p>
      <div class="row"><strong>${money(p.price)}</strong>
        <button class="add" data-add="${p.id}" aria-label="Add ${p.name} to cart">${icon('plus')}</button>
      </div>
    </div>
  </article>`
}

function render() {
  const term = $('query').value.trim().toLowerCase()
  const featured = ['vector', 'breeze', 'launch', 'vista', 'halo', 'link', 'aero', 'charge']
  const matches = group === 'Best Sellers' ? featured.map(product) : products.filter(p => {
    const relevant = group === all || group === p.category || (group === 'Wishlist' && favorites.has(p.id))
      || (group === 'New arrivals' && p.badge === 'New')
    return relevant && [p.name, p.category, ...p.specs, p.description].join(' ').toLowerCase().includes(term)
  })
  const sort = $('sort').value
  if (sort === 'low') matches.sort((a, b) => a.price - b.price)
  if (sort === 'high') matches.sort((a, b) => b.price - a.price)
  if (sort === 'name') matches.sort((a, b) => a.name.localeCompare(b.name))
  $('title').textContent = term ? 'Search results' : group
  const empty = group === 'Wishlist' ? 'Use the heart on any product to save it here.' : 'No products match your search.'
  $('grid').innerHTML = matches.map(card).join('') ||
    `<div class="empty">${empty}<a href="#shop">Browse all products</a></div>`
}

function browse(route, category) {
  const home = route === 'home'
  $('store').hidden = !home
  $('catalog').hidden = false
  $('page').hidden = true
  group = { home: 'Best Sellers', wishlist: 'Wishlist', new: 'New arrivals' }[route]
    || categories.find(c => slug(c) === category) || all
  $('query').value = ''
  $('searchbar').hidden = route !== 'search'
  $('see-all').hidden = !home
  $('filters').hidden = home || route === 'wishlist' || route === 'search'
  $('filters').innerHTML = [all, 'New arrivals', ...categories].map(c => {
    const href = c === all ? '#shop' : c === 'New arrivals' ? '#new' : categoryLink(c)
    return `<a href="${href}" aria-current="${c === group}">${c}</a>`
  }).join('')
  render()
  if (route === 'search') $('query').focus()
}

function panel(title, content) {
  $('panel').innerHTML = `<h2 id="panel-title">${title}</h2>${content}`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}

function details(p) {
  panel(p.name, `${photo(p)}<span class="category">${p.category}</span>
    <p>${p.description}</p>
    <div class="specs">${p.specs.map(s => '<span>' + s + '</span>').join('')}</div>
    <button class="primary" data-add="${p.id}">Add to cart · ${money(p.price)} ${icon('basket')}</button>`)
}

function page(title, content) {
  $('page').innerHTML = `<h1>${title}</h1>${content}`
  document.title = title + ' · RootFPV'
}

function cartLines() {
  return [...cart].map(([id, quantity]) => ({ id, quantity, price: product(id).price }))
}

function lines(items, editable = false) {
  return items.map(({ id, quantity, price }) => {
    const p = product(id)
    const controls = editable ? `<div class="quantity">
        <button data-minus="${id}" aria-label="Decrease ${p.name}">−</button>${quantity}
        <button data-add="${id}" aria-label="Increase ${p.name}" ${quantity === 99 ? 'disabled' : ''}>+</button>
        <button class="remove" data-remove="${id}" aria-label="Remove ${p.name}">Remove</button>
      </div>` : `<p>${quantity} × ${money(price)}</p>`
    return `<div class="line">${p ? photo(p) : ''}
      <div><strong>${p?.name || 'Previous product'}</strong>${controls}</div>
      <strong>${money(quantity * price)}</strong></div>`
  }).join('')
}

function showCart(drawer = false) {
  if (!cart.size) return page('Shopping cart', '<p>Your cart is empty.</p>' + shopLink)
  const summary = `<div class="row total"><strong>Subtotal</strong><strong>${money(subtotal())}</strong></div>
    <p>Delivery is calculated at checkout.</p>
    <a class="primary" href="#checkout">Checkout ${icon('arrow')}</a>`
  if (drawer) {
    panel('Added to cart', lines(cartLines()) + summary +
      '<a class="outline" href="#cart">View cart (' + itemCount() + ')</a><button class="link" data-continue>Continue shopping</button>')
  } else {
    page('Shopping cart', `<div class="split"><div>${lines(cartLines(), true)}${shopLink}</div>
      <aside>${summary}</aside></div>`)
  }
}

function changeQuantity(button) {
  const data = button.dataset
  const id = data.add || data.minus || data.remove
  const n = (cart.get(id) || 0) + (data.add ? 1 : -1)
  if (n <= 0 || data.remove) cart.delete(id)
  else cart.set(id, Math.min(99, n))
  sync()
  const onCart = currentRoute === 'cart'
  if (onCart) dialog.close()
  showCart(!onCart)
  if (n > 99) $('panel-title').textContent = 'Cart limit reached (99 per item)'
}

const methodFor = id => shipping.methods.find(m => m.id === id)
const rate = method => subtotal() >= method.freeFrom ? 0 : method.fee
function totals(total, delivery) {
  const fee = delivery?.fee || 0
  return `<div class="row"><span>Subtotal</span>${money(total - fee)}</div>
    <div class="row"><span>${delivery ? methodFor(delivery.method).name : 'Delivery'}</span>${feeLabel(fee)}</div>
    <div class="row total"><strong>Total (USD)</strong><strong>${money(total)}</strong></div>`
}

function selection(form) {
  const method = methodFor(form.elements.method.value)
  return { method: method.id, country: form.elements.country.value, fee: rate(method) }
}

function review(form) {
  const delivery = selection(form)
  const pickup = delivery.method === 'pickup'
  $('address').disabled = $('address').hidden = pickup
  $('pickup').hidden = !pickup
  $('pickup').textContent = 'Pickup location · ' + locations[delivery.country]
  $('totals').innerHTML = totals(subtotal() + delivery.fee, delivery)
}

function checkout() {
  if (!cart.size) return page('Checkout', '<p>Your cart is empty.</p>' + shopLink)
  const destinations = Object.entries(shipping.destinations).map(([id, name]) =>
    `<option value="${id}">${name}</option>`).join('')
  const methods = shipping.methods.map((method, i) =>
    `<label class="method"><input type="radio" name="method" value="${method.id}" ${i === 0 ? 'checked' : ''}>
      <span>${method.name}<small>${method.days}</small></span><strong>${feeLabel(rate(method))}</strong></label>`).join('')
  page('Checkout', `<form id="checkout" class="split" autocomplete="off">
    <div>
      <h2>Delivery details</h2>
      <p>Use sample details for this demo. Your name, email and street address stay in this tab.</p>
      <label>Country<select name="country">${destinations}</select></label>
      <label>Full name<input name="customer" required maxlength="80" pattern=".*\\S.*" value="Alex Pilot"></label>
      <label>Email<input name="email" required maxlength="150" type="email" value="alex@example.com"></label>
      <fieldset id="address">
        <label>Street address<input name="street" required maxlength="150" pattern=".*\\S.*" value="12 Example Street"></label>
        <label>City<input name="city" required maxlength="80" pattern=".*\\S.*" value="Dubai"></label>
      </fieldset>
      <fieldset><legend>Delivery method</legend>${methods}</fieldset>
      <p id="pickup"></p>
    </div>
    <aside>
      <div class="row"><h2>Order summary</h2><a href="#cart">Edit cart</a></div>
      ${lines(cartLines())}
      <div id="totals"></div>
      <p>Demo payment · No money will be collected and no items will be shipped.</p>
      <button class="primary" type="submit">Place order ${icon('arrow')}</button>
      <div id="failure" role="alert"></div>
    </aside>
  </form>`)
  const form = $('checkout')
  form.onchange = event => {
    if (event.target.name === 'country') form.elements.city.value = form.elements.country.value === 'AE' ? 'Dubai' : 'Chennai'
    review(form)
  }
  form.onsubmit = submitOrder
  review(form)
}

const localDetails = new Map()
async function submitOrder(event) {
  event.preventDefault()
  if (busy || !cart.size) return
  const form = event.currentTarget
  const { country, method, fee } = selection(form)
  const items = [...cart].map(([id, quantity]) => ({ id, quantity }))
  const payload = { items, delivery: { country, method }, total: subtotal() + fee }
  const fingerprint = JSON.stringify(payload)
  if (pendingRequest?.fingerprint !== fingerprint) {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    const key = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
    pendingRequest = { fingerprint, key }
    sync()
  }
  const info = new FormData(form)
  const contact = ['customer', 'email', 'street', 'city'].map(field => info.get(field)).filter(Boolean)
  busy = true
  form.inert = true
  form.querySelector('button').textContent = 'Placing order…'
  $('failure').textContent = ''
  try {
    const order = await request('/api/orders', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, requestKey: pendingRequest.key })
    })
    lastOrder = order.id
    orderCache.set(order.id, order)
    localDetails.set(order.id, contact.join(' · '))
    orders.add(order.id)
    pendingRequest = undefined
    cart.clear()
    sync()
    location.replace('#order/' + order.id)
  } catch (error) {
    form.inert = false
    form.querySelector('button').textContent = 'Place order'
    form.querySelector('#failure').textContent = error.cause === 409
      ? 'Your order has changed. Refresh the store and review your cart.'
      : 'Could not confirm your order. Your cart is saved. Please try again.'
  } finally {
    busy = false
  }
}

async function readOrder(id) {
  if (!validId(id)) throw new Error('Invalid order', { cause: 404 })
  if (!orderCache.has(id)) orderCache.set(id, await request('/api/orders/' + id))
  return orderCache.get(id)
}

const number = id => '#' + id.slice(0, 8).toUpperCase()
const date = order => new Date(order.created).toLocaleDateString('en-US', { dateStyle: 'medium' })

async function orderHistory() {
  if (!orders.size) return page('My orders', '<p>No orders have been placed in this browser yet.</p>' + shopLink)
  page('My orders', '<p>Loading orders…</p>')
  const rows = await Promise.all([...orders].reverse().map(async id => {
    try {
      const order = await readOrder(id)
      const p = product(order.items[0].id)
      const count = order.items.reduce((sum, item) => sum + item.quantity, 0)
      return `<a class="line" href="#order/${id}">${p ? photo(p) : ''}
        <div><strong>Order ${number(id)}</strong><p>${date(order)} · ${count} item${count > 1 ? 's' : ''}</p></div>
        <strong>${money(order.total)}</strong>${icon('arrow')}</a>`
    } catch {
      return `<a class="line" href="#order/${id}">Order ${number(id)} · Unable to load. Try again</a>`
    }
  }))
  if (currentRoute === 'orders') page('My orders', '<p>Orders placed in this browser</p>' + rows.join('') + shopLink)
}

async function receipt(id) {
  page('Order details', '<p>Loading receipt…</p>')
  try {
    const order = await readOrder(id)
    if (currentRoute !== 'order/' + id) return
    const d = order.delivery
    const destination = d ? (d.method === 'pickup' ? locations[d.country] + ', ' : '') + shipping.destinations[d.country] : ''
    page(lastOrder === id ? 'Order confirmed' : 'Order details', `
      <p class="confirmation">${icon('check')} Demo order placed · No payment or shipment</p>
      <div class="split">
        <div>
          <h2>Order ${number(id)}</h2>
          <p>${date(order)}</p>
          ${lines(order.items)}
          <div class="actions">
            <a href="#orders">My orders</a>
            <button class="link" data-print>Print receipt</button>
            <a href="/api/orders/${id}" target="_blank" rel="noopener">JSON receipt</a>
          </div>
        </div>
        <aside>
          <h2>Order summary</h2>
          <p id="contact"></p>
          <p>${destination}</p>
          ${totals(order.total, d)}
          <button class="primary" data-reorder="${id}">Buy again ${icon('basket')}</button>
          ${shopLink}
        </aside>
      </div>`)
    $('contact').textContent = localDetails.get(id) || ''
  } catch (error) {
    if (currentRoute !== 'order/' + id) return
    const message = error.cause === 404 ? 'Check your receipt link.' : 'Unable to load your order. Please refresh to try again.'
    page('Order unavailable', `<p>${message}</p><a class="more" href="#orders">My orders</a>`)
  }
}

function deliveryPage() {
  const methods = shipping.methods.map(m => `<div class="line"><div><strong>${m.name}</strong>
    <p>${m.days}${m.freeFrom ? ' · Free on orders of ' + money(m.freeFrom) + ' or more' : ''}</p></div>
    <strong>${feeLabel(m.fee)}</strong></div>`).join('')
  page('Delivery & pickup', `<p>Demo delivery is available in the United Arab Emirates and India. No items are shipped.</p>
    ${methods}<p>Choose store pickup for Deira, Dubai or Chennai, India.</p>${shopLink}`)
}

function route() {
  if (busy) return history.replaceState(null, '', '#checkout')
  currentRoute = location.hash.slice(1) || 'home'
  if (/^(history|future)(\/|$)/.test(currentRoute)) {
    currentRoute = currentRoute.startsWith('future') ? 'timeline/future' : currentRoute.replace(/^history/, 'timeline')
    history.replaceState(null, '', '#' + currentRoute)
  }
  const [view, id] = currentRoute.split('/')
  if (view === 'order' && currentRoute !== 'order/' + id) return location.replace('#orders')
  dialog.close()
  closeMenus()
  flight.close()
  $('explore').hidden = true
  for (const link of $('navigation').querySelectorAll('a')) {
    const active = link.hash === '#' + currentRoute || (['timeline', 'racing'].includes(view) && link.hash === '#' + view)
    link.setAttribute('aria-current', active ? 'page' : 'false')
  }
  window.scrollTo(0, 0)
  $('store').hidden = $('catalog').hidden = true
  $('page').hidden = false
  switch (view) {
    case 'lab':
    case 'timeline':
    case 'workbench':
    case 'racing':
      $('explore').hidden = false
      $('page').hidden = true
      return flight.open(view, id)
    case 'cart': return showCart()
    case 'checkout': return checkout()
    case 'orders': return orderHistory()
    case 'order': return receipt(id)
    case 'delivery': return deliveryPage()
    default:
      browse(['home', 'shop', 'new', 'wishlist', 'search'].includes(view) ? view : 'home', id)
      if (!$('store').hidden) feature(0)
      document.title = view === 'home' ? 'RootFPV — Drone racing, technology & gear' : group + ' · RootFPV'
  }
}

$('query').oninput = render
$('sort').onchange = render
$('dismiss').onclick = () => dialog.close()
dialog.onclick = e => { if (e.target === dialog) dialog.close() }
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenus() })

document.addEventListener('click', event => {
  const button = event.target.closest('button')
  const link = event.target.closest('a')
  if (busy) return event.preventDefault()
  if (button?.id === 'menu-toggle') {
    button.setAttribute('aria-expanded', button.getAttribute('aria-expanded') !== 'true')
    return
  }
  closeMenus(!link && event.target.closest('details'))
  if (link && link.hash && link.hash === location.hash) {
    event.preventDefault()
    return route()
  }
  if (!button) return
  const data = button.dataset
  if ('step' in data) return feature(slide + Number(data.step))
  if ('slide' in data) return feature(Number(data.slide))
  if ('continue' in data) return dialog.close()
  if ('print' in data) return window.print()
  if (data.detail) return details(product(data.detail))
  if (data.like) {
    if (!favorites.delete(data.like)) favorites.add(data.like)
    sync()
    if (group === 'Wishlist') render()
    else button.setAttribute('aria-pressed', favorites.has(data.like))
  }
  if (data.reorder) {
    for (const { id, quantity } of orderCache.get(data.reorder).items) {
      if (product(id)) cart.set(id, Math.min(99, (cart.get(id) || 0) + quantity))
    }
    sync()
    location.hash = 'cart'
  }
  if (data.add || data.minus || data.remove) changeQuantity(button)
})

async function init() {
  try {
    const [catalog, rates] = await Promise.all([request('/api/products'), request('/api/shipping')])
    products = catalog
    shipping = rates
    categories = [...new Set(products.map(p => p.category))]
    load()
    navigation()
    window.addEventListener('hashchange', route)
    window.addEventListener('storage', event => {
      if (busy || event.key !== 'rootfpv') return
      const previousCart = JSON.stringify([...cart])
      load()
      if (!$('catalog').hidden) render()
      if (currentRoute === 'orders') orderHistory()
      if (previousCart !== JSON.stringify([...cart])) {
        dialog.close()
        if (currentRoute === 'cart' || currentRoute === 'checkout') route()
      }
    })
    route()
  } catch {
    $('store').hidden = true
    $('grid').innerHTML = '<div class="empty">Catalog unavailable. Check the API and <a href="./">try again</a>.</div>'
  }
}
init()
