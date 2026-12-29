// Fictional simulator parameters. Physical fit is specific to the RootFPV catalog.
const bench = (() => {
  const steps = [
    ['frame', 'Frame', 'Choose a chassis. The 3-inch Swift takes mini electronics. The 5-inch Vector has space for a larger stack.'],
    ['motors', 'Motors', 'Fit four matching motors, one per arm. Higher output requires a stronger speed controller.'],
    ['esc', 'Speed controller', 'The four-in-one ESC drives the motors. Match its mounting pattern and current rating to the build.'],
    ['fc', 'Flight controller', 'The flight controller sits above the ESC and translates radio commands into changes in motor speed.'],
    ['rx', 'Radio receiver', 'The receiver listens to the pilot’s radio. Both options work with our virtual ELRS transmitter.'],
    ['camera', 'FPV camera', 'Fit the front camera. Choose analog for a light build or digital for HD video.'],
    ['vtx', 'Video transmitter', 'Match the transmitter to the camera. The simulator pairs it with compatible virtual goggles.'],
    ['props', 'Propellers', 'Install a full set of four. Diagonal pairs spin in the same direction. Low pitch softens the response.'],
    ['battery', 'Battery', 'More capacity adds mass. Compare the simulated flight time and thrust before choosing your pack.']
  ]
  const specs = {
    frame: { frame: [105, 5], swift: [47, 3] },
    motors: { motor: [32, 5], surge: [35, 5], violet: [11, 3] },
    esc: { esc: [14, 5], boost: [19, 5], miniESC: [8, 3] },
    fc: { board: [9, 5], miniFC: [5, 3] },
    rx: { rx: [2], dual: [5] },
    camera: { nano: [5], prism: [11] },
    vtx: { vtx: [8], digital: [22] },
    props: { tri: [17, 5], aqua: [15, 5], miniProp: [7, 3] },
    battery: { pulse: [212, 5], enduro: [275, 5], spark: [94, 3] }
  }
  const presets = {
    racer: ['frame', 'surge', 'boost', 'board', 'rx', 'nano', 'vtx', 'tri', 'pulse'],
    micro: ['swift', 'violet', 'miniESC', 'miniFC', 'rx', 'nano', 'vtx', 'miniProp', 'spark'],
    hd: ['frame', 'motor', 'esc', 'board', 'dual', 'prism', 'digital', 'aqua', 'enduro']
  }
  const preset = key => Object.fromEntries(steps.map(([slot], i) => [slot, presets[key][i]]))
  const quantity = slot => slot === 'motors' ? 4 : 1
  const size = build => specs.frame[build.frame]?.[1]
  const label = build => build.frame === 'swift' ? 'Swift 3' : 'Vector 5'

  function conflict(build, slot, id) {
    if (!Object.hasOwn(specs[slot], id)) return 'Unknown part'
    if (slot === 'frame') return ''
    if (!build.frame) return 'Install a frame first'
    const required = specs[slot][id][1]
    if (required && size(build) !== required) return 'Requires a ' + required + '-inch frame'
    if (slot === 'esc' && id === 'esc' && build.motors === 'surge') return 'Surge motors need the Drive Pro 55A'
    if (slot === 'vtx' && build.camera && (build.camera === 'nano') !== (id === 'vtx')) {
      return build.camera === 'nano' ? 'Requires the Prism HD Camera' : 'Requires the Nano FPV Camera'
    }
    return ''
  }

  // Apply in assembly order so changing an upstream part only releases incompatible parts.
  function normalize(input) {
    const build = {}
    for (const [slot] of steps) {
      const id = input?.[slot]
      if (typeof id === 'string' && !conflict(build, slot, id)) build[slot] = id
    }
    return build
  }

  function analyze(build, lookup) {
    const items = steps.filter(([key]) => build[key]).map(([slot]) => {
      const id = build[slot]
      const n = quantity(slot)
      return { id, quantity: n, grams: specs[slot][id][0] * n, price: lookup(id).price * n }
    })
    const grams = items.reduce((sum, i) => sum + i.grams, 0)
    const total = items.reduce((sum, i) => sum + i.price, 0)
    const result = { items, grams, total, complete: items.length === steps.length }
    if (!result.complete) return result
    const force = { motor: 1050, surge: 1240, violet: 330 }[build.motors]
    const capacity = { pulse: 1300, enduro: 1800, spark: 850 }[build.battery]
    const small = size(build) === 3
    const glide = build.props === 'aqua'
    const ratio = force * 4 * (glide ? .89 : 1) / grams
    const load = (small ? 10 : 18) * (grams / (small ? 225 : 500)) ** 1.35
    const minutes = capacity * .048 / load * (glide ? 1.09 : 1)
    const maxSpeed = Math.round(19 + ratio * 2 - (small ? 2 : 0))
    const handling = Math.min(1.25, .7 + ratio * .035 + (small ? .27 : 0))
    return { ...result, ratio, minutes, maxSpeed, handling, key: items.map(i => i.id).join('-'), name: label(build) }
  }

  const storageKey = 'rootfpv.workbench.v1'
  let library
  function read() {
    if (library) return library
    let saved
    try { saved = JSON.parse(localStorage.getItem(storageKey)) } catch {}
    const slots = [0, 1, 2].map(i => {
      const entry = saved?.slots?.[i]
      const parts = normalize(entry?.parts)
      const stats = analyze(parts, product)
      return { parts, tested: stats.complete && entry.tested === stats.key ? stats.key : null }
    })
    library = { slots, index: [0, 1, 2].includes(saved?.index) ? saved.index : 0 }
    return library
  }

  function flightProfile() {
    const { slots, index } = read()
    const entry = slots[index]
    const stats = analyze(entry.parts, product)
    return stats.complete && entry.tested === stats.key ? stats : null
  }

  function mount(host) {
    const { slots } = read()
    const entry = () => slots[library.index]
    const undo = [], redo = []
    const firstGap = parts => steps.find(([k]) => !parts[k])?.[0] || 'test'
    let active = firstGap(entry().parts)
    let picked, model, disposed = false, expanded = false, message = ''
    let throttle = 0, spun = false
    host.innerHTML = `<section class="wrap bench" aria-label="Drone build simulator">
      <div class="bench-title row">
        <div><div class="eyebrow">DIY simulator</div><h1>Workbench</h1></div>
        <div class="bench-tools">
          <select id="bay" aria-label="Saved builds"></select>
          <select id="starter" aria-label="Load a preset">
            <option value="">Load preset</option><option value="racer">5″ Race</option>
            <option value="micro">3″ Micro</option><option value="hd">5″ HD cruiser</option>
          </select>
          <button data-tool="undo" aria-label="Undo" title="Undo">↶</button>
          <button data-tool="redo" aria-label="Redo" title="Redo">↷</button>
          <button data-tool="reset">Reset</button>
        </div>
      </div>
      <div class="bench-body">
        <div id="stages" class="bench-panel"></div>
        <div class="assembly">
          <div class="scene">
            <div id="workspace" aria-label="Interactive drone model"></div>
            <div class="scene-head row"><span id="model-label"></span>
              <button data-view="explode" aria-pressed="false">Exploded view</button></div>
            <div class="scene-foot row">
              <span id="view-tip">Drag to rotate<span> · Select a part to edit</span></span>
              <div class="cam-controls">
                <button data-view="reset" title="Reset view" aria-label="Reset view">3D</button>
                <button data-view="top">Top</button>
                <button data-view="out" aria-label="Zoom out">−</button>
                <button data-view="in" aria-label="Zoom in">+</button>
              </div>
            </div>
          </div>
          <div class="bench-metrics" id="metrics"></div>
        </div>
        <div class="bench-panel" id="selection"></div>
      </div>
      <div class="row bench-status"><span id="autosave"></span>
        <span>Fictional parts and simulated performance · For virtual builds only</span></div>
      <p id="feedback" role="status"></p>
      <details class="bill"><summary>Parts list <span id="bill-total"></span>${icon('down')}</summary>
        <div id="parts-list"></div></details>
    </section>`
    const find = selector => host.querySelector(selector)
    const root = find('.bench')
    const button = action => find('[data-tool="' + action + '"]')
    const getStats = () => analyze(entry().parts, product)

    function save() {
      try {
        localStorage.setItem(storageKey, JSON.stringify(library))
        find('#autosave').textContent = '● Saved in this browser'
      } catch { find('#autosave').textContent = 'Storage unavailable · This tab only' }
    }

    function commit(parts, notice = '') {
      undo.push(entry())
      redo.length = 0
      slots[library.index] = { parts, tested: null }
      active = firstGap(parts)
      picked = null
      message = notice
      render()
    }

    function select(slot) {
      active = slot
      picked = null
      message = ''
      render()
    }

    function showModel() {
      const parts = entry().parts
      const preview = picked && parts[active] !== picked
      const draft = preview ? normalize({ ...parts, [active]: picked }) : parts
      const labelNode = find('#model-label')
      labelNode.className = preview ? 'preview' : ''
      labelNode.textContent = preview ? 'Preview · ' + product(picked).name :
        parts.frame ? label(parts) + (expanded ? ' · Layers' : ' · Assembly') : 'Empty bench'
      model?.update(draft, expanded, throttle, preview ? active : null)
    }

    function render() {
      const parts = entry().parts
      const stats = getStats()
      throttle = 0
      spun = false
      picked = active === 'test' ? null : picked || parts[active] ||
        Object.keys(specs[active]).find(id => !conflict(parts, active, id))
      find('#bay').innerHTML = slots.map(({ parts }, i) =>
        `<option value="${i}" ${i === library.index ? 'selected' : ''}>Build ${i + 1} · ${parts.frame ? label(parts) : 'Empty'}</option>`).join('')
      button('undo').disabled = !undo.length
      button('redo').disabled = !redo.length
      button('reset').disabled = !stats.items.length
      find('#stages').innerHTML = `<div class="row stage-head">Assembly <span>${stats.items.length} / 9</span></div>
        <progress value="${stats.items.length}" max="9" aria-label="Installed components"></progress>
        <div class="stage-list">${[...steps, ['test', 'Flight check']].map(([slot, name], index) => {
          const installed = parts[slot] || (slot === 'test' && entry().tested)
          return `<button data-slot="${slot}" aria-pressed="${slot === active}" ${!parts.frame && slot !== 'frame' ? 'disabled' : ''}>
            <span class="${installed ? 'fitted' : ''}">${installed ? icon('check') : String(index + 1).padStart(2, '0')}</span>${name}</button>`
        }).join('')}</div>`
      find('#metrics').innerHTML = [['Weight', stats.grams + ' g'], ['Thrust / weight', stats.complete ? stats.ratio.toFixed(1) + ' : 1' : '—'],
        ['Est. flight', stats.complete ? stats.minutes.toFixed(1) + ' min' : '—'], ['Parts total', money(stats.total)]]
        .map(([title, value]) => `<div><span>${title}</span><strong>${value}</strong></div>`).join('')
      find('#feedback').textContent = message
      find('#selection').innerHTML = active === 'test' ? checks(stats) : options(parts)
      find('#bill-total').textContent = money(stats.total)
      find('#parts-list').innerHTML = stats.items.length ? stats.items.map(i =>
        `<div class="row"><button data-detail="${i.id}">${i.quantity} × ${product(i.id).name}</button>
          <span>${i.grams} g</span><strong>${money(i.price)}</strong></div>`).join('') +
        `<div class="bill-actions"><button data-tool="export">Download CSV</button>
          <button class="primary" data-tool="cart">Add parts to cart ${icon('basket')}</button></div>`
        : '<p>Install a frame to start your parts list.</p>'
      const stage = find('.stage-list [aria-pressed=true]')
      if (stage) stage.parentElement.scrollLeft = stage.offsetLeft - 10
      showModel()
      save()
    }

    function options(parts) {
      const index = steps.findIndex(([key]) => key === active)
      const [, title, help] = steps[index]
      const n = quantity(active)
      const installed = parts[active]
      const next = normalize({ ...parts, [active]: picked })
      const removed = Object.keys(parts).filter(k => !next[k])
      const action = installed === picked ? 'Continue' : (installed ? 'Replace' : 'Install') + (n === 4 ? ' four motors' : ' ' + title.toLowerCase())
      const choices = Object.keys(specs[active])
      const blocked = id => Boolean(conflict(parts, active, id))
      choices.sort((a, b) => Number(blocked(a)) - Number(blocked(b)))
      return `<small>Step ${String(index + 1).padStart(2, '0')} / 09</small><h2>${title}</h2><p>${help}</p>
        <div class="part-options">${choices.map(id => {
          const p = product(id)
          const reason = conflict(parts, active, id)
          return `<button data-pick="${id}" aria-pressed="${picked === id}" ${reason ? 'disabled' : ''}>
            <span class="thumb">${photo(p)}</span>
            <span><strong>${p.name}</strong>${id === installed ? '<em>Installed</em>' : ''}<span>${reason || p.specs.slice(0, 2).join(' · ')}</span>
              <b>${n === 4 ? '4 × ' + money(p.price) + ' · ' : ''}${money(p.price * n)} · ${specs[active][id][0] * n} g</b></span></button>`
        }).join('')}</div>
        ${removed.length ? `<p class="warning">Changing this part will remove ${removed.map(k => product(parts[k]).name).join(', ')}.</p>` : ''}
        <button class="primary" data-tool="install">${action} ${icon('arrow')}</button>
        ${installed ? `<button class="remove-part" data-tool="remove">${active === 'frame' ? 'Remove frame and all parts' : 'Remove part'}</button>` : ''}`
    }

    function checks(stats) {
      if (!stats.complete) {
        const missing = steps.filter(([k]) => !entry().parts[k])
        return `<small>Flight check</small><h2>Missing parts</h2><p>Finish assembly to unlock the throttle test.</p>
          ${missing.map(([k, title]) => `<button class="missing" data-slot="${k}">Install ${title} ${icon('arrow')}</button>`).join('')}`
      }
      const verified = entry().tested === stats.key
      return `<small>Flight check</small><h2>${verified ? 'Ready to race' : 'Test your quad'}</h2>
        <p>${verified ? 'Your simulated build is cleared for a time trial.' : 'Raise the virtual throttle above 25%, then return to zero to finish the motor test.'}</p>
        <div class="test-lines"><span>Frame and stack · ${size(entry().parts)}″</span>
          <span>Power system · ${size(entry().parts) === 3 ? '4S' : '6S'}</span>
          <span>Radio · ELRS linked</span>
          <span>Video · ${entry().parts.camera === 'nano' ? 'Analog' : 'Digital HD'} linked</span></div>
        <label class="test-power">Virtual throttle <output for="power" id="power-out">0%</output>
          <input type="range" id="power" value="0" min="0" max="100" step="1"></label>
        <div id="motor-test" role="status">${verified ? '4 motors passed' : 'Awaiting throttle'} · ${Math.round(stats.maxSpeed * 3.6)} km/h race limit</div>
        <button class="primary" data-tool="fly" ${verified ? '' : 'disabled'}>${icon('play')} Test flight</button>
        <button class="cart-set" data-tool="cart">Add build · ${money(stats.total)} ${icon('basket')}</button>`
    }

    function addParts() {
      const { items } = getStats()
      if (items.some(i => (cart.get(i.id) || 0) + i.quantity > 99)) {
        panel('Cart limit', '<p>One of these items would exceed 99 units. Adjust your cart, then try again.</p><a href="#cart" class="primary">View cart</a>')
        return
      }
      items.forEach(i => cart.set(i.id, (cart.get(i.id) || 0) + i.quantity))
      sync()
      showCart(true)
    }

    function exportList() {
      const rows = getStats().items.map(i => [i.id, product(i.id).name, i.quantity, i.grams, i.price])
      const csv = [['SKU', 'Part', 'Quantity', 'Weight (g)', 'Total (USD)'], ...rows].map(row => row.join(',')).join('\r\n')
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
      const a = document.createElement('a')
      a.href = url
      a.download = 'rootfpv-build-' + (library.index + 1) + '.csv'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }

    find('#bay').onchange = e => {
      library.index = Number(e.target.value)
      undo.length = redo.length = 0
      select(firstGap(entry().parts))
    }
    find('#starter').onchange = e => {
      if (e.target.value) commit(preset(e.target.value), 'Preset loaded. Undo to return to your previous build.')
      e.target.value = ''
    }

    root.oninput = event => {
      if (event.target.id !== 'power') return
      throttle = event.target.valueAsNumber
      if (throttle > 25) spun = true
      find('#power-out').textContent = throttle + '%'
      model?.power(throttle)
      if (!throttle && spun) {
        entry().tested = getStats().key
        spun = false
        render()
        return
      }
      find('#motor-test').textContent = throttle ? (spun ? '4 motors responding · Return to zero' : 'Increase throttle above 25%') : 'Motors stopped'
      button('fly').disabled = throttle !== 0 || !entry().tested
    }

    root.onclick = event => {
      const target = event.target.closest('button')
      if (!target || target.disabled) return
      const { slot, pick, tool, view } = target.dataset
      const parts = entry().parts
      if (slot) return select(slot)
      if (pick) {
        picked = pick
        find('#selection').innerHTML = options(parts)
        showModel()
        return
      }
      if (view === 'explode') {
        expanded = !expanded
        target.setAttribute('aria-pressed', expanded)
        showModel()
      } else if (view) model?.view(view)
      if (tool === 'install') {
        if (parts[active] === picked) return select(firstGap(parts))
        commit(normalize({ ...parts, [active]: picked }), product(picked).name + ' installed.')
      }
      if (tool === 'remove') commit(normalize({ ...parts, [active]: null }))
      if (tool === 'reset') commit({}, 'Build cleared. Undo to restore it.')
      if (tool === 'undo' || tool === 'redo') {
        const [from, to] = tool === 'undo' ? [undo, redo] : [redo, undo]
        to.push(entry())
        slots[library.index] = from.pop()
        select(firstGap(entry().parts))
      }
      if (tool === 'fly' && flightProfile() && !throttle) location.hash = 'racing/build'
      if (tool === 'cart') addParts()
      if (tool === 'export') exportList()
    }
    render()
    import('./model.js').then(({ createModel }) => {
      if (disposed) return
      model = createModel(find('#workspace'), select)
      showModel()
    }).catch(() => {
      if (!disposed) find('#workspace').textContent = 'Model unavailable. Reload to try again.'
    })
    return () => {
      disposed = true
      model?.dispose()
    }
  }

  return { mount, flightProfile, normalize, analyze, preset, steps, specs, conflict }
})()
