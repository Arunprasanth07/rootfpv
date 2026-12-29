// A short FPV time trial. World coordinates use metres, with +z down the track.
const courses = {
  Dubai: [[0, 4], [-4, 4], [-6, 6], [0, 7], [5, 5], [5, 3], [-1, 3],
    [-6, 5], [-2, 8], [4, 7], [6, 4], [0, 4]],
  Chennai: [[0, 4], [5, 7], [-3, 8], [-6, 4], [2, 3], [6, 6], [-2, 7],
    [5, 3], [-4, 4], [2, 8], [-6, 5], [0, 3]]
}
const spacing = 42
const limit = (v, min, max) => Math.min(max, Math.max(min, v))

function newRun(profile) {
  return { x: 0, y: 4, z: 0, vx: 0, vy: 0, speed: 21, time: 0, gate: 0, hits: 0, feedback: '', fade: 0,
    maxSpeed: profile?.maxSpeed ?? 35, handling: profile?.handling ?? 1 }
}

function advance(run, gates, dx, dy, dt) {
  // Split the frame at the gate plane so scoring doesn't depend on refresh rate.
  if (run.gate === gates.length) return
  const gateZ = (run.gate + 1) * spacing
  const crossing = (gateZ - run.z) / run.speed
  const step = Math.min(dt, crossing)
  const targetX = dx * 11 * run.handling
  const targetY = dy * 8 * run.handling
  const response = 1 - Math.exp(-step * 10)
  const dvx = (targetX - run.vx) * response
  const dvy = (targetY - run.vy) * response
  run.x = limit(run.x + targetX * step - dvx / 10, -9, 9)
  run.y = limit(run.y + targetY * step - dvy / 10, 1, 10)
  run.vx += dvx
  run.vy += dvy
  run.z += run.speed * step
  run.time += step
  run.fade = Math.max(0, run.fade - step)
  if (dt < crossing) return
  run.z = gateZ
  const [gx, gy] = gates[run.gate++]
  const error = Math.max(Math.abs(gx - run.x) / 3, Math.abs(gy - run.y) / 2.25)
  if (error <= 1) {
    run.hits++
    run.speed = Math.min(run.maxSpeed, run.speed + (2 - 1.5 * error) * run.handling)
    run.feedback = error < .25 ? 'CENTRE BONUS' : 'GATE CLEAR'
  } else {
    run.speed = 21
    run.time += 2
    run.feedback = 'MISSED  +2 s'
  }
  run.fade = .65
  if (dt > step) advance(run, gates, dx, dy, dt - step)
}

function drawTrack(ctx, run, gates, reduceMotion) {
  const width = ctx.canvas.width
  const height = ctx.canvas.height
  const focal = Math.min(height * .88, width * .75)
  const horizon = height * .46
  const extent = Math.max(width, height)
  ctx.save()
  ctx.translate(width / 2, horizon)
  if (!reduceMotion) ctx.rotate(-run.vx * .012)
  const sky = ctx.createLinearGradient(0, -height * .5, 0, height * .5)
  for (const [at, color] of [[0, '#050914'], [.25, '#162748'], [.46, '#e47352'], [.5, '#3c2334'], [.51, '#273145'], [1, '#090c16']]) {
    sky.addColorStop(at, color)
  }
  ctx.fillStyle = sky
  ctx.fillRect(-extent, -extent, extent * 2, extent * 2)
  const rect = (x, y, w, h, color) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  const line = (x, y, x2, y2, color, weight) => {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x2, y2)
    ctx.strokeStyle = color
    ctx.lineWidth = weight
    ctx.stroke()
  }
  // Distant skyline and track lights stay fixed in world space while the camera rolls.
  for (let i = -43; i <= 43; i++) {
    const x = i * width / 72 - run.x * focal / 320
    const h = (.03 + .11 * Math.abs(Math.sin(i * 13) ** 5)) * height
    rect(x, -h, width / 70, h + 1, '#11192b')
    if (h > height * .08) rect(x + width / 144, -h * 1.2, 1.5, h / 5, '#101321')
    for (let j = 1; j < 6; j++) {
      rect(x + width / 300, -h * j / 6, width / 200, 1.6, j % 3 ? '#547297' : '#e69c79')
    }
  }
  rect(-extent, 0, extent * 2, extent, '#101728')
  for (let i = -5; i <= 5; i++) {
    const x = (i * 3 - run.x) * extent / run.y
    line(0, 0, x, extent, '#253042', 1.5)
  }
  for (let i = 55; i >= 1; i--) {
    const z = i * 6 - run.z % 6
    const scale = focal / z
    const y = run.y * scale
    if (y > extent) continue
    line(-extent, y, extent, y, '#222d41', 1.5)
    for (const side of [-1, 1]) {
      const x = (side * 12 - run.x) * scale
      const s2 = focal / (z + 4.8)
      line(x, y, (side * 12 - run.x) * s2, run.y * s2, '#fe6023', scale * .16)
      if ((i + Math.floor(run.z / 6)) % 4 === 0) {
        rect(x, y - 10 * scale, .17 * scale, 10 * scale, '#43536b')
        ctx.shadowColor = '#9edaff'
        ctx.shadowBlur = 12
        rect(x - scale, y - 10 * scale, scale * 2, scale * .45, '#e2f6ff')
        ctx.shadowBlur = 0
      }
    }
  }
  // Draw far gates first. The active opening is six metres across.
  for (let i = gates.length - 1; i >= run.gate; i--) {
    const z = spacing * (i + 1) - run.z
    if (z < .6 || z > 240) continue
    const s = focal / z
    const [gx, gy] = gates[i]
    const x = (gx - run.x) * s
    const y = (run.y - gy) * s
    const active = i === run.gate
    const color = active ? '#ff641b' : '#5fcaff'
    const w = 3.15 * s
    const h = 2.4 * s
    ctx.globalAlpha = active ? 1 : Math.max(.25, 1 - z / 245)
    for (const side of [-1, 1]) {
      line(x + side * w, y + h, x + side * w, run.y * s, '#586379', s * .12)
    }
    line(x - w, run.y * s, x + w, run.y * s, color + '66', s * .1)
    ctx.shadowColor = color
    ctx.shadowBlur = active ? 16 : 5
    ctx.strokeStyle = color
    ctx.lineWidth = Math.max(2, .32 * s)
    ctx.strokeRect(x - w, y - h, w * 2, h * 2)
    ctx.shadowBlur = 0
    ctx.strokeStyle = '#fff3dc'
    ctx.lineWidth = Math.max(1, s * .06)
    ctx.strokeRect(x - w, y - h, w * 2, h * 2)
    if (active) {
      ctx.textAlign = 'center'
      ctx.font = 'bold ' + Math.max(14, height * .035) + 'px monospace'
      ctx.fillStyle = '#fff'
      ctx.fillText('G' + (i + 1), x, y - h - height * .025)
    }
  }
  ctx.restore()
  // The reticle stays centred on the pilot's forward view.
  const cx = width / 2
  const unit = height / 400
  for (const sign of [-1, 1]) {
    line(cx + sign * unit * 16, horizon, cx + sign * unit * 5, horizon, '#fff', 2 * unit)
  }
  rect(cx - unit * 2, horizon - unit * 2, unit * 4, unit * 4, '#fff')
  if (run.fade > 0) {
    ctx.globalAlpha = Math.min(1, run.fade * 4)
    ctx.textAlign = 'center'
    ctx.font = 'bold ' + height * .036 + 'px monospace'
    ctx.fillStyle = run.feedback.startsWith('GATE') ? '#72ffc0' : '#ff9a76'
    ctx.fillText(run.feedback, cx, height * .75)
    ctx.globalAlpha = 1
  }
}

function startCircuit(el, profile = null) {
  const recordKey = name => 'rootfpv.best.' + name + (profile ? '.' + profile.key : '')
  el.innerHTML = `<p class="intro">Aim for the centre of each orange gate for the biggest speed boost. A miss resets your speed and costs two seconds.</p>
    ${profile ? `<a class="build-link" href="#workbench">${profile.name} · ${profile.grams} g · ${Math.round(profile.maxSpeed * 3.6)} km/h limit · Edit build ${icon('arrow')}</a>` : ''}
    <div class="track" tabindex="0" aria-label="FPV gate racing time trial">
      <canvas aria-label="First-person view of a 12-gate course"></canvas>
      <div class="row hud"><span id="gate"></span><span id="timer"></span><span id="velocity"></span></div>
      <div id="overlay"></div>
      <div id="progress"></div>
    </div>
    <div class="race-actions row"><p>Steer with the arrow keys, WASD or a drag. Press P to pause.</p>
      <button id="pause" disabled>Pause</button><button id="reset">Restart</button></div>
    <div class="reading">
      <h2>What does a pilot see?</h2>
      <p>In a first-person view (FPV) race, pilots wear goggles showing the feed from a camera on their quad. The course runs through gates and around flags in a set order. In a time trial, the clock is the opponent.</p>
      <h3>Look one gate ahead</h3>
      <p>Use the blue gates to plan your exit. If the next gate is on the left, aim just left of centre in the orange one. You’ll have less ground to cover on the next turn.</p>
      <h3>From the screen to the sticks</h3>
      <p>This arcade course handles forward motion for you. A real pilot manages throttle for thrust, pitch to tilt forward or back, roll to bank sideways and yaw to turn the nose. Each race has its own scoring rules.</p>
      <a class="source" href="https://www.multigp.com/whats-fpv-drone-racing/" target="_blank" rel="noopener">Racing guide · MultiGP ↗</a>
      <button class="more" data-detail="launch">Explore a starter kit ${icon('arrow')}</button>
    </div>`
  const find = selector => el.querySelector(selector)
  const track = find('.track')
  const canvas = find('canvas')
  const ctx = canvas.getContext('2d')
  const overlay = find('#overlay')
  const pause = find('#pause')
  const keys = new Set()
  const lifecycle = new AbortController()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let state, run, frame, last, drag
  let course = 'Dubai'
  const best = {}
  for (const name of Object.keys(courses)) {
    try { best[name] = Number(localStorage.getItem(recordKey(name))) } catch {}
  }
  function update() {
    drawTrack(ctx, run, courses[course], reduced)
    find('#gate').textContent = 'GATE ' + Math.min(run.gate + 1, 12) + '/12'
    find('#timer').textContent = run.time.toFixed(2) + ' s'
    find('#velocity').textContent = Math.round(run.speed * 3.6) + ' km/h'
    find('#progress').style.width = Math.min(100, run.z / (spacing * 12) * 100) + '%'
  }
  function screen(mode) {
    cancelAnimationFrame(frame)
    state = mode
    keys.clear()
    drag = null
    pause.disabled = mode !== 'flying'
    overlay.hidden = mode === 'flying'
    if (mode === 'flying') {
      track.focus({ preventScroll: true })
      last = performance.now()
      frame = requestAnimationFrame(tick)
      return
    }
    const done = mode === 'finished'
    const paused = mode === 'paused'
    const record = best[course]
    const heading = done ? run.time.toFixed(2) + ' s' : paused ? 'Paused' : 'Choose a circuit'
    const result = done ? run.hits + '/12 gates cleared · ' + ((12 - run.hits) * 2) + ' s penalty' : '12 gates · 504 m'
    overlay.innerHTML = `<small>${result}</small><h2>${heading}</h2>
      ${paused ? '' : `<div class="choices">${Object.keys(courses).map(name =>
        `<button data-course="${name}" aria-pressed="${name === course}">${name}</button>`).join('')}</div>`}
      <span>${course} · ${record ? 'Best ' + record.toFixed(2) + ' s' : 'No time yet'}</span>
      <button class="primary" id="launch">${icon('play')}${paused ? 'Resume' : done ? 'Race again' : 'Start run'}</button>`
    find('#launch').onclick = () => {
      if (!paused) run = newRun(profile)
      screen('flying')
    }
    el.querySelectorAll('[data-course]').forEach(button => {
      button.onclick = () => {
        course = button.dataset.course
        reset()
      }
    })
  }

  function tick(now) {
    const dt = limit((now - last) / 1000, 0, .1)
    last = now
    const pressed = (a, b) => Number(keys.has(a) || keys.has(b))
    const dx = drag ? limit((drag.x - run.x) / 1.6, -1, 1) : pressed('ArrowRight', 'KeyD') - pressed('ArrowLeft', 'KeyA')
    const dy = drag ? limit((drag.y - run.y) / 1.4, -1, 1) : pressed('ArrowUp', 'KeyW') - pressed('ArrowDown', 'KeyS')
    advance(run, courses[course], dx, dy, dt)
    update()
    if (run.gate === courses[course].length) {
      if (!best[course] || run.time < best[course]) {
        best[course] = run.time
        try { localStorage.setItem(recordKey(course), run.time) } catch {}
      }
      screen('finished')
    } else frame = requestAnimationFrame(tick)
  }

  function reset() {
    run = newRun(profile)
    screen('ready')
    update()
  }
  function resize() {
    const scale = Math.min(devicePixelRatio, 2)
    canvas.width = Math.round(track.clientWidth * scale)
    canvas.height = Math.round(track.clientHeight * scale)
    update()
  }
  const watch = (event, callback) => window.addEventListener(event, callback, { signal: lifecycle.signal })
  const steer = event => {
    const bounds = canvas.getBoundingClientRect()
    drag = {
      x: ((event.clientX - bounds.left) / bounds.width - .5) * 18,
      y: 10 - (event.clientY - bounds.top) / bounds.height * 9
    }
  }
  canvas.onpointerdown = event => {
    if (state !== 'flying') return
    canvas.setPointerCapture(event.pointerId)
    steer(event)
  }
  canvas.onpointermove = event => { if (drag && canvas.hasPointerCapture(event.pointerId)) steer(event) }
  canvas.onlostpointercapture = () => { drag = null }
  const suspend = () => { if (state === 'flying') screen('paused') }
  watch('blur', suspend)
  const control = event => {
    if (event.code && event.code !== 'Unidentified') return event.code
    return event.key.length === 1 ? 'Key' + event.key.toUpperCase() : event.key
  }
  watch('keydown', event => {
    if (state !== 'flying' || event.ctrlKey || event.altKey || event.metaKey) return
    const key = control(event)
    if (key === 'Escape' || key === 'KeyP') return suspend()
    if (!['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(key)) return
    event.preventDefault()
    keys.add(key)
  })
  watch('keyup', event => keys.delete(control(event)))
  watch('resize', resize)
  pause.onclick = suspend
  find('#reset').onclick = reset
  reset()
  resize()
  return () => {
    lifecycle.abort()
    cancelAnimationFrame(frame)
  }
}
