import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

// Exercise the same classic script served to the browser without starting a canvas.
const script = readFileSync(new URL('../web/racing.js', import.meta.url), 'utf8')
const { courses, newRun, advance } = runInNewContext(script + '\n;({courses, newRun, advance})')

test('centre passes beat edge passes and a miss resets the boost', () => {
  const run = newRun()
  const gates = [[0, 4], [5, 4]]
  advance(run, gates, 0, 0, 2)
  assert.equal(run.hits, 1)
  assert.equal(run.speed, 23)
  const edge = newRun()
  edge.x = 3
  advance(edge, gates, 0, 0, 2)
  assert.equal(edge.hits, 1)
  assert.ok(edge.speed < run.speed)
  advance(run, gates, 0, 0, 2)
  assert.equal(run.gate, 2)
  assert.equal(run.hits, 1)
  assert.equal(run.speed, 21)
  assert.equal(run.time, 2 + 42 / 23 + 2)
})

for (const [city, gates] of Object.entries(courses)) {
  test(city + ' can be flown cleanly with the same time at 30 and 120 FPS', () => {
    const times = [30, 120].map(fps => {
      const run = newRun()
      const clamp = n => Math.min(1, Math.max(-1, n))
      for (let frame = 0; frame < fps * 30 && run.gate < gates.length; frame++) {
        const [x, y] = gates[run.gate]
        advance(run, gates, clamp((x - run.x) / 1.6), clamp((y - run.y) / 1.4), 1 / fps)
      }
      assert.equal(run.hits, 12)
      assert.equal(run.z, 504)
      assert.ok(run.time < 24)
      const finish = run.time
      advance(run, gates, 0, 0, 1)
      assert.equal(run.time, finish)
      return finish
    })
    assert.ok(Math.abs(times[0] - times[1]) < .01)
  })
}
