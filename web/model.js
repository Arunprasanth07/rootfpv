import * as T from './vendor/three/three.module.min.js'

// Positive Z is the nose. The scene uses relative model units, not fabrication dimensions.
const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]]
const dark = 0x212733
const black = 0x101216
const silver = 0xabb7c4
const gold = 0xf19c29
const orange = 0xff520d

function buildQuad(parts, expanded, preview) {
  const body = new T.Group()
  const rotors = []
  const small = parts.frame === 'swift'
  const accent = small ? 0xa55af0 : orange
  const span = small ? 40 : 50
  const lift = expanded ? 1 : 0
  const materials = new Map()
  function material(color) {
    if (!materials.has(color)) {
      const metal = [silver, gold, dark].includes(color)
      materials.set(color, new T.MeshStandardMaterial({ color, roughness: metal ? .33 : .5, metalness: metal ? .5 : .14 }))
    }
    return materials.get(color)
  }
  function mesh(parent, geometry, color, x, y, z) {
    const obj = new T.Mesh(geometry, material(color))
    obj.position.set(x, y, z)
    parent.add(obj)
    return obj
  }
  const box = (p, x, y, z, w, h, d, color) => mesh(p, new T.BoxGeometry(w, h, d), color, x, y, z)
  const round = (p, x, y, z, r, h, color, sides = 24) =>
    mesh(p, new T.CylinderGeometry(r, r, h, sides), color, x, y, z)
  function group(slot, x = 0, y = 0, z = 0) {
    const g = new T.Group()
    body.add(g)
    g.userData.slot = slot
    g.position.set(x, y, z)
    return g
  }
  function bolt(p, x, y, z, r = 1) {
    round(p, x, y, z, r, .72, silver, 10)
    round(p, x, y + .4, z, r * .54, .18, black, 6)
  }
  function wire(p, points, color, radius = .58) {
    const path = new T.CatmullRomCurve3(points.map(v => new T.Vector3(...v)))
    mesh(p, new T.TubeGeometry(path, 12, radius, 6, false), color, 0, 0, 0)
  }
  // Layered carbon plates, arm braces and standoffs.
  const frame = group('frame')
  box(frame, 0, 0, 0, 25, 2.4, 70, dark)
  for (const sign of [-1, 1]) {
    box(frame, 0, -.2, 0, 9, 3, span * 2.84, 0x313844).rotation.y = sign * Math.PI / 4
    box(frame, 0, 1.34, 0, 6, .25, span * 2.7, dark).rotation.y = sign * Math.PI / 4
    box(frame, sign * 10, 19, 0, 4.5, 1.8, 70, 0x363c48)
    for (const z of [-32, -14, 14, 32]) {
      round(frame, sign * 10, 10, z, 1.58, 17, accent, 12)
      round(frame, sign * 10, 3, z, 2, 2.3, black)
      bolt(frame, sign * 10, 20, z, 1.45)
      bolt(frame, sign * 10, -1.75, z)
    }
    for (const z of [-28, -20, 20, 28]) {
      box(frame, sign * 6, 19, z, 2.5, 1.6, 14, dark).rotation.y = sign * Math.PI / 4
    }
    box(frame, sign * 9, 10, 29, 1.8, 16, 11, dark)
    round(frame, sign * 10.1, 10, 29, 2.4, 1, silver).rotation.z = Math.PI / 2
  }
  for (const z of [-32, -14, 14, 32]) box(frame, 0, 19, z, 23, 1.8, 5, 0x353b48)
  for (const [i, [sx, sz]] of corners.entries()) {
    const x = span * sx, z = span * sz
    round(frame, x, 0, z, 9.4, 3.2, dark)
    round(frame, x, -1.8, z, 9, .9, accent)
    for (const [a, b] of corners) {
      round(frame, x + a * 3.6, 1.6, z + b * 3.6, 1.1, .2, black, 8)
      bolt(frame, x + a * 3.6, -2.4, z + b * 3.6, .88)
    }
    for (let d = 17; d < span - 9; d += 5) {
      box(frame, sx * d, 1.5, sz * d, 4, .2, 1.3, 0x0c1118).rotation.y = sx * sz * Math.PI / 4
    }
    if (parts.motors) {
      const motor = group('motors', x, lift * 11, z)
      const bell = parts.motors === 'surge' ? 0x84bd21 : accent
      round(motor, 0, 3, 0, 8.4, 2.7, black)
      round(motor, 0, 6, 0, 7, 4, 0x9f3e12)
      for (let j = 0; j < 12; j++) {
        const a = Math.PI * j / 6
        round(motor, 6.2 * Math.cos(a), 6.7, 6.2 * Math.sin(a), 1.45, 4.6, 0xeb762a, 7)
      }
      round(motor, 0, 10, 0, 8.8, 4.4, bell)
      round(motor, 0, 9, 0, 8.9, 1.8, black)
      round(motor, 0, 12.3, 0, 7.3, .5, dark)
      for (let a = 0; a < 3; a++) box(motor, 0, 12.7, 0, 2, .7, 16, bell).rotation.y = a * Math.PI / 3
      round(motor, 0, 15, 0, 2.1, 6, silver)
      if (parts.esc && !expanded) {
        for (let j = -1; j <= 1; j++) {
          wire(motor, [[-sx * 5, 4, -sz * 5], [-x / 2 + j, 2.5, -z / 2 - j * sx * sz],
            [-x + sx * 10 + j, 6, -z + sz * 10 - j * sx * sz]], j === 0 ? 0xdf4921 : black)
        }
      }
    }
    if (parts.props) {
      const prop = group('props', x, 14 + lift * 27, z)
      rotors.push(prop)
      prop.rotation.y = i * .7
      const radius = small ? 29 : 40
      const color = parts.props === 'aqua' ? 0x04be93 : accent
      for (let a = 0; a < 3; a++) {
        const arm = new T.Group()
        arm.rotation.y = a * 2 * Math.PI / 3
        prop.add(arm)
        const blade = new T.Shape()
        blade.moveTo(0, -2)
        blade.bezierCurveTo(9, -3, radius * .75, -9, radius, -1)
        blade.bezierCurveTo(radius, 5, radius * .62, 6, 0, 2)
        const geometry = new T.ExtrudeGeometry(blade, { depth: .6, bevelEnabled: false, curveSegments: 10 })
        const wing = mesh(arm, geometry, color, 0, 0, 0)
        wing.rotation.x = Math.PI / 2 + (i % 2 ? -.25 : .25)
      }
      round(prop, 0, 0, 0, 4.2, 3, color)
      round(prop, 0, 2.2, 0, 3.1, 2.1, dark, 6)
      bolt(prop, 0, 3.3, 0, 1.75)
    }
  }
  function circuit(slot, y, z, w, tint) {
    const pcb = group(slot, 0, y, z)
    box(pcb, 0, 0, 0, w, 1.1, w, tint)
    const r = w * .39
    for (const [x, b] of corners) {
      round(pcb, x * r, 0, b * r, w * .08, 2.5, gold, 10)
      bolt(pcb, x * r, 1.3, b * r, w * .05)
      box(pcb, x * w * .18, 1.1, b * w * .28, w * .18, 1.5, w * .15, black)
    }
    box(pcb, 0, 1.2, 0, w * .31, 1.5, w * .31, 0x303a41).rotation.y = .78
    for (const s of [-1, 1]) {
      for (let q = -2; q <= 2; q++) box(pcb, s * r, .7, q * w * .1, w * .12, .4, w * .054, gold)
    }
    return pcb
  }
  if (parts.esc) circuit('esc', 5 + lift * 15, 0, 23, parts.esc === 'miniESC' ? 0x1968b8 : dark)
  if (parts.fc) {
    const fc = circuit('fc', 11 + lift * 30, 0, 22, 0x13674d)
    box(fc, 10, 1.7, 0, 4, 2.4, 6, silver)
    box(fc, 12.1, 1.7, 0, .2, 1.3, 4, black)
  }
  if (parts.rx) {
    const rx = circuit('rx', 4 + lift * 13, -24, 14, parts.rx === 'dual' ? 0xbd3221 : dark)
    for (const s of parts.rx === 'dual' ? [-1, 1] : [1]) {
      wire(rx, [[s * 5, 1, -6], [s * 11, 2, -11], [s * 28, 3, -16]], black, .9)
      box(rx, s * 28, 3, -16, 2, 2, 17, dark)
    }
  }
  if (parts.vtx) {
    const video = circuit('vtx', 12 + lift * 30, -24 - lift * 8, 16, 0xcc551a)
    if (parts.vtx === 'digital') for (let i = -5; i <= 5; i += 2) box(video, i, 3, 0, 1.3, 2.4, 14, silver)
    wire(video, [[0, 0, -7], [0, 2, -14], [0, 19, -23]], dark, 1.2)
    round(video, 0, 21, -24, 3, 10, black).rotation.x = -.5
    round(video, 0, 21, -24, 3.1, 1.6, accent).rotation.x = -.5
  }
  if (parts.camera) {
    const cam = group('camera', 0, 10 + lift * 10, 29 + lift * 20)
    cam.rotation.x = -.25
    box(cam, 0, 0, 0, 16, 14, 12, parts.camera === 'prism' ? 0x582a90 : dark)
    for (const [z, r, c] of [[6, 7.2, black], [8, 6.8, silver], [9, 6.3, black], [10, 4.6, 0x163c66], [10.5, 3, 0x091424]]) {
      round(cam, 0, 0, z, r, 2, c).rotation.x = Math.PI / 2
    }
    round(cam, 1.8, 1.9, 11.6, .9, .1, 0x89d9ff).rotation.x = Math.PI / 2
  }
  if (parts.battery) {
    const pack = group('battery', 0, 31 + lift * 34, -3)
    const size = parts.battery === 'enduro' ? 52 : small ? 36 : 44
    const tint = parts.battery === 'enduro' ? 0x67bc21 : small ? 0x322244 : 0x1846b0
    box(pack, 0, 0, 0, 21, 20, size, tint)
    for (const s of [-1, 1]) {
      box(pack, 0, 0, s * size * .5, 20, 19, 1.6, dark)
      box(pack, 0, 0, s * 10, 22, 21, 6, black)
      box(pack, 0, 10.6, s * 10, 12, .4, 1, accent)
      wire(pack, [[s * 3, 0, -size / 2], [s * 3, 2, -size / 2 - 5], [14, -2, -size / 2 - 5 + s]], s > 0 ? 0xf02e18 : dark, 1.15)
    }
    box(pack, 16, -3, -size / 2 - 5, 6, 5, 6, gold)
  }
  // Tint the proposed component without changing materials shared by installed parts.
  if (preview && preview !== 'frame') {
    const tinted = new Map()
    for (const part of body.children) {
      if (part.userData.slot !== preview) continue
      part.traverse(node => {
        if (!node.isMesh) return
        const original = node.material
        if (!tinted.has(original)) {
          const copy = original.clone()
          copy.color.lerp(new T.Color(0x45caff), .5)
          copy.emissive.setHex(0x053745)
          tinted.set(original, copy)
        }
        node.material = tinted.get(original)
      })
    }
  }
  return { body, rotors }
}

// Software projection keeps the same component geometry usable without WebGL.
function softwareRenderer(canvas) {
  const ctx = canvas.getContext('2d')
  const normal = new T.Vector3(), u = new T.Vector3(), v = new T.Vector3()
  const light = new T.Vector3(1, 2, 1).normalize()
  const projector = new T.Matrix4(), transform = new T.Matrix4()
  return {
    setSize(w, h) { canvas.width = w; canvas.height = h },
    render(scene, camera) {
      const faces = []
      scene.updateMatrixWorld()
      camera.updateMatrixWorld()
      projector.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      scene.traverse(mesh => {
        if (!mesh.isMesh) return
        const { index, attributes: { position } } = mesh.geometry
        const points = []
        const matrix = transform.multiplyMatrices(projector, mesh.matrixWorld)
        for (let i = 0; i < position.count; i++) points.push(new T.Vector3().fromBufferAttribute(position, i))
        const projected = points.map(p => p.clone().applyMatrix4(matrix))
        const vertex = i => index ? index.getX(i) : i
        for (let i = 0; i < (index?.count || position.count); i += 3) {
          const a = vertex(i), b = vertex(i + 1), c = vertex(i + 2)
          const [p, q, r] = [projected[a], projected[b], projected[c]]
          if ((q.x - p.x) * (r.y - p.y) <= (q.y - p.y) * (r.x - p.x)) continue
          normal.crossVectors(u.subVectors(points[b], points[a]), v.subVectors(points[c], points[a])).transformDirection(mesh.matrixWorld)
          const shade = .58 + Math.max(0, normal.dot(light)) * 1.2
          faces.push([p.z + q.z + r.z, p, q, r, mesh.material.color.clone().multiplyScalar(shade).getStyle()])
        }
      })
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.save()
      ctx.translate(canvas.width / 2, canvas.height / 2)
      ctx.scale(canvas.width / 2, -canvas.height / 2)
      ctx.lineWidth = 1 / canvas.width
      for (const [, p, q, r, color] of faces.sort((a, b) => b[0] - a[0])) {
        ctx.fillStyle = ctx.strokeStyle = color
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(q.x, q.y)
        ctx.lineTo(r.x, r.y)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
      }
      ctx.restore()
    },
    dispose() {}
  }
}

export function createModel(container, select) {
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 900)
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
  const renderer = context ? new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true }) : softwareRenderer(canvas)
  renderer.setPixelRatio?.(Math.min(devicePixelRatio, 2))
  container.replaceChildren(canvas)
  scene.add(new T.HemisphereLight(0xf0f5ff, 0x8292a8, 1.8))
  for (const [x, y, z, color, power] of [[50, 130, 30, 0xfff0db, 2.3], [-70, 32, -60, 0xb3d8ff, 4], [0, 5, 100, 0xff9152, 1]]) {
    const lamp = new T.DirectionalLight(color, power)
    lamp.position.set(x, y, z)
    scene.add(lamp)
  }
  let yaw = .59, pitch = .62, zoom = 1, drag, quad, expanded, width, height
  let frame, throttle = 0, previous = 0, signature
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  function draw() {
    if (!width || !height || !quad) return
    const target = expanded ? 31 : 9
    const radius = 330 * Math.cos(pitch)
    camera.position.set(radius * Math.sin(yaw), target + 330 * Math.sin(pitch), radius * Math.cos(yaw))
    camera.lookAt(0, target, 0)
    const aspect = width / height
    const span = quad.rotors.length ? 240 : 188
    const v = Math.max(span / aspect, span * Math.sin(pitch) + (expanded ? 96 : 38), 152) / zoom
    camera.left = -v * aspect / 2
    camera.right = -camera.left
    camera.top = v / 2
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }
  function resize() {
    width = container.clientWidth
    height = container.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height, false)
    draw()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(container)
  resize()

  function clear() {
    if (!quad) return
    scene.remove(quad.body)
    const materials = new Set()
    quad.body.traverse(o => {
      if (o.isMesh) {
        o.geometry.dispose()
        materials.add(o.material)
      }
    })
    materials.forEach(m => m.dispose())
  }
  function spin(now) {
    const dt = Math.min(50, now - previous)
    previous = now
    quad.rotors.forEach((rotor, i) => { rotor.rotation.y += (i % 2 ? -1 : 1) * dt * throttle * .00018 })
    draw()
    frame = requestAnimationFrame(spin)
  }
  function power(value) {
    throttle = value
    cancelAnimationFrame(frame)
    if (value && !reduced) {
      previous = performance.now()
      frame = requestAnimationFrame(spin)
    }
  }
  function update(parts, explode, speed, preview = null) {
    const key = JSON.stringify([parts, explode, preview])
    if (signature !== key) {
      signature = key
      clear()
      expanded = explode
      quad = buildQuad(parts, expanded, preview)
      scene.add(quad.body)
      draw()
    }
    power(speed)
  }
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max))
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, yaw, pitch }
  }
  canvas.onpointermove = e => {
    if (!drag) return
    yaw = drag.yaw - (e.clientX - drag.x) * .012
    pitch = clamp(drag.pitch + (e.clientY - drag.y) * .011, -.95, 1.569)
    draw()
  }
  canvas.onpointerup = e => {
    if (!drag || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) return
    const hit = new T.Raycaster()
    hit.setFromCamera({ x: e.offsetX / width * 2 - 1, y: 1 - e.offsetY / height * 2 }, camera)
    let node = hit.intersectObject(quad.body)[0]?.object
    while (node && !node.userData.slot) node = node.parent
    if (node) select(node.userData.slot)
  }
  canvas.onlostpointercapture = () => { drag = null }
  function view(command) {
    if (command === 'reset') { yaw = .59; pitch = .62; zoom = 1 }
    if (command === 'top') { yaw = Math.PI; pitch = 1.569; zoom = 1 }
    if (command === 'in' || command === 'out') zoom = clamp(zoom * (command === 'in' ? 1.18 : 1 / 1.18), .65, 2.8)
    draw()
  }
  return { update, power, view, dispose() {
    power(0)
    observer.disconnect()
    clear()
    renderer.dispose()
    renderer.forceContextLoss?.()
  } }
}
