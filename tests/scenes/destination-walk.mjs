// Runs in the page, for the scene `destination`: finds the way to anywhere on a destination for the figure's own body, by the
// same solid shapes that stop it, and then walks there by the keys. It knows nothing about any place in particular.

/** Puts `window.guide` on the page for the destination with this id. */
export function walker(id) {
  const { sim, input, stage } = game,
    { terrain, physics, character: c } = sim,
    { rapier } = sim.build,
    land = terrain.offshore.find(o => o.spec.id === id),
    SQUARE = 116,
    // Half the figure's height without its round ends, and from its feet to its middle.
    HALF = 0.52,
    MIDDLE = 0.86,
    FLAT = { x: 0, y: 0, z: 0, w: 1 },
    NO_SENSORS = 8,
    // A figure swims with its feet this far down, and in less water than this it walks.
    SWIMS = -0.95,
    WADES = -0.72,
    // What it steps over, and what it jumps onto.
    RISES = [0.33, 0.8, 1.15],
    DROP = 9
  const guide = (window.guide = { land })
  /** Makes all the ground of the destination solid at once, for the ways are found over all of it. */
  guide.load = () => {
    terrain.ensure(land.x, land.z, SQUARE)
    guide.play(2)
  }
  /** Plays so many frames without drawing them, or until `done` is true. The clock that keys go by runs ahead too. */
  guide.play = (n, done) => {
    if (window.ahead === undefined) {
      const now = performance.now.bind(performance)
      window.ahead = 0
      performance.now = () => now() + window.ahead
    }
    const own = Object.getOwnPropertyDescriptor(stage, 'render')
    stage.render = () => stage.camera.updateMatrixWorld()
    try {
      for (let i = 0; i < n; i++) {
        if (done?.(i)) return i
        window.ahead += 1000 / 60
        game.frame(1 / 60)
      }
      return n
    } finally {
      if (own) Object.defineProperty(stage, 'render', own)
      else delete stage.render
    }
  }
  /** Meters in the destination's own measure, as its file has them. */
  guide.own = p => [p.x - land.x, p.y, p.z - land.z].map(v => +v.toFixed(1))
  const shapes = [0.35, 0.3].map(r => new rapier.Capsule(HALF, r))
  const mine = shape => ({
    free: (x, y, z) =>
      !physics.intersectionWithShape({ x, y: y + MIDDLE, z }, FLAT, shape, NO_SENSORS, undefined, c.collider),
    cast: (x, y, z, dx, dy, dz) =>
      physics.castShape(
        { x, y: y + MIDDLE, z },
        FLAT,
        { x: dx, y: dy, z: dz },
        shape,
        0,
        1,
        true,
        NO_SENSORS,
        undefined,
        c.collider,
      ),
  })
  guide.roomOf = p =>
    terrain.rooms.find(
      r => Math.abs(p.x - r.x) < r.half[0] && Math.abs(p.z - r.z) < r.half[1] && p.y > r.y - 1 && p.y < r.y + r.high,
    )
  /** Whether a figure whose feet are here is in something solid. */
  guide.inside = p => !mine(shapes[1]).free(p.x, p.y + 0.12, p.z)
  /** Whether it is under the ground. */
  guide.under = () => c.pos.y < terrain.heightAt(c.pos.x, c.pos.z) - 0.7

  const DX = [1, -1, 0, 0, 1, 1, -1, -1],
    DZ = [0, 0, 1, -1, 1, -1, 1, -1],
    known = [new Map(), new Map()]
  let as = ''
  /** One step from a place to the one beside it, for a body of this shape: the height there and what it costs, or null. */
  function step(from, x, z, { free, cast }) {
    const dx = x - from.x,
      dz = z - from.z
    for (const rise of RISES) {
      const top = from.y + rise
      if (!free(from.x, top, from.z)) return null
      if (cast(from.x, top, from.z, dx, 0, dz)) continue
      const down = cast(x, top, z, 0, -DROP, 0)
      if (!down && (terrain.dry || top - DROP > WADES)) return null
      const ground = down ? top - down.time_of_impact * DROP : -99,
        wet = !terrain.dry && ground < WADES,
        y = wet ? Math.min(from.y, SWIMS) : ground
      if (wet && from.y > 6) return null
      const up = y - from.y
      return {
        x,
        y: wet ? SWIMS : y,
        z,
        wet,
        cost: Math.hypot(dx, dz) * (wet ? 3 : 1) + (up > 0.33 ? 3 : 0) + (up < -1.2 ? 9 : 0),
      }
    }
    return null
  }
  /**
   * The cheapest way from the figure to the first place that is `there`. `off` says about how many meters a place still is from it.
   * With no way, it gives the way to the nearest place that can be reached.
   */
  function way(there, off, fine, avoid) {
    const cell = fine ? 0.35 : 0.7,
      body = mine(shapes[fine]),
      now = terrain.doors.map(d => d.open).join() + sim.build.revision
    if (now !== as) for (const m of known) m.clear()
    as = now
    const at = v => Math.floor(v / cell),
      middle = n => (n + 0.5) * cell,
      name = p => `${at(p.x)},${at(p.z)},${Math.round(p.y * 2)}`,
      heap = [],
      // The least first.
      push = (f, node) => {
        let i = heap.length
        heap.push([f, node])
        while (i) {
          const up = (i - 1) >> 1
          if (heap[up][0] <= heap[i][0]) break
          ;[heap[up], heap[i]] = [heap[i], heap[up]]
          i = up
        }
      },
      pop = () => {
        const first = heap[0],
          last = heap.pop()
        if (heap.length) {
          heap[0] = last
          for (let i = 0; ;) {
            const a = 2 * i + 1,
              b = a + 1
            let least = i
            if (a < heap.length && heap[a][0] < heap[least][0]) least = a
            if (b < heap.length && heap[b][0] < heap[least][0]) least = b
            if (least === i) break
            ;[heap[least], heap[i]] = [heap[i], heap[least]]
            i = least
          }
        }
        return first[1]
      },
      start = { x: c.pos.x, y: Math.max(c.pos.y, c.swimming ? SWIMS : -99), z: c.pos.z, wet: c.swimming, far: 0 }
    start.name = name(start)
    const best = new Map([[start.name, 0]])
    let near = start,
      least = off(start),
      found = null
    push(least, start)
    while (heap.length && best.size < 150_000) {
      const p = pop()
      if (p.far > best.get(p.name) + 1e-6) continue
      const left = off(p)
      if (left < least) {
        least = left
        near = p
      }
      if (there(p)) {
        found = p
        break
      }
      for (let d = 0; d < 8; d++) {
        const x = middle(at(p.x) + DX[d]),
          z = middle(at(p.z) + DZ[d])
        if (Math.max(Math.abs(x - land.x), Math.abs(z - land.z)) > SQUARE) continue
        const key = `${p.name} ${d}`
        let to = p === start ? undefined : known[fine].get(key)
        if (to === undefined) {
          to = step(p, x, z, body)
          if (p !== start) known[fine].set(key, to)
        }
        if (!to) continue
        const n = name(to),
          far = p.far + to.cost + (avoid.has(n) ? 40 : 0)
        if (far >= (best.get(n) ?? Infinity) - 1e-6) continue
        best.set(n, far)
        push(far + Math.max(0, off(to)), { ...to, name: n, far, from: p })
      }
    }
    const path = []
    for (let p = found ?? near; p; p = p.from) path.unshift(p)
    return { found: !!found, path, left: least }
  }
  /** Follows a way by the keys. Gives why it ended early, if it did. */
  function follow(path, there, tally) {
    const { keys } = input,
      hold = (key, on) => (on ? keys.add(key) : keys.delete(key))
    let i = 1,
      since = 0,
      best = Infinity,
      why = '',
      was = c.pos.clone()
    guide.play(60 * 240, () => {
      const p = c.pos,
        gone = Math.hypot(p.x - was.x, p.z - was.z)
      tally[c.swimming ? 'swum' : 'walked'] += gone
      was = p.clone()
      if (guide.under() || gone > 4) {
        why = 'fell'
        return true
      }
      // The last bit is walked too, so as to stand where the way ends.
      while (i < path.length && Math.hypot(path[i].x - p.x, path[i].z - p.z) < (i === path.length - 1 ? 0.25 : 0.45)) {
        i++
        best = Infinity
        since = 0
      }
      if (i >= path.length) return true
      const to = path[i],
        d = Math.hypot(to.x - p.x, to.z - p.z)
      if (d < best - 0.05) {
        best = d
        since = 0
      } else if (++since > 100) {
        why = 'stuck'
        return true
      }
      game.yaw = Math.atan2(p.x - to.x, p.z - to.z)
      game.view.looked = game.clock
      hold('KeyW', true)
      hold('ShiftLeft', path.length - i > 3)
      hold('Space', (to.y > p.y + 0.3 && !to.wet) || since > 40)
      return false
    })
    for (const k of ['KeyW', 'ShiftLeft', 'Space']) keys.delete(k)
    guide.play(12)
    return { why: why || (there(c.pos) ? '' : 'short'), at: path[Math.min(i, path.length - 1)] }
  }
  /** Whether there is floor on every side of a place too, so that nobody slides off an edge there. */
  const steady = p =>
    [0, 1, 2, 3].every(n =>
      physics.castRay(
        new rapier.Ray({ x: p.x + DX[n] * 0.8, y: p.y + 0.5, z: p.z + DZ[n] * 0.8 }, { x: 0, y: -1, z: 0 }),
        1,
        true,
        NO_SENSORS,
        undefined,
        c.collider,
      ),
    )
  const goals = {
    /**
     * Beside a point: this near on the ground, and no farther up or down than `tall`. `clear` are points to stay away from, and
     * with `sameRoom` there is no wall of a room between. */
    beside: ({ x, y, z, near, tall = 99, clear = [], sameRoom }) => ({
      there: p =>
        (!sameRoom || (guide.roomOf({ x, y, z }) ?? guide.roomOf(p)) === guide.roomOf(p)) &&
        Math.hypot(p.x - x, p.z - z) < near &&
        Math.abs(p.y - y) < tall &&
        !clear.some(q => Math.hypot(p.x - q.x, p.z - q.z) < q.near),
      off: p => Math.hypot(p.x - x, p.z - z) - near,
    }),
    /** Anywhere out of the water. */
    dry: () => ({ there: p => p.y > 0.3, off: p => Math.max(0, 0.3 - p.y) }),
    /** Well inside a room: in its middle if one can stand there. `part` is how much of it counts as the middle. */
    room: ({ key, part, dry }) => {
      const r = terrain.rooms.find(q => q.key === key),
        out = p => [Math.abs(p.x - r.x) - r.half[0] * part, Math.abs(p.z - r.z) - r.half[1] * part]
      return {
        there: p =>
          (!dry || (p.y > 0.3 && steady(p))) && out(p).every(v => v < 0) && p.y > r.y - 1 && p.y < r.y + r.high - 1.5,
        off: p => Math.hypot(...out(p).map(v => Math.max(0, v))),
      }
    },
  }
  /**
   * Goes somewhere on foot, swimming where there is water, and says how that went. It tries again by another way when it gets caught
   * on something. `at` is where it stands in the end, and `left` how many meters are missing. When there
   * is no way it goes as near as it can, or not at all if `quiet`.
   */
  guide.go = (kind, spec, quiet) => {
    guide.load()
    const { there, off } = goals[kind](spec),
      tally = { walked: 0, swum: 0 },
      avoid = new Set()
    let last = { why: '' },
      left = 0,
      no = false
    for (let n = 0; n < 5; n++) {
      if (there(c.pos)) return { ok: true, ...tally, at: guide.own(c.pos) }
      let w = way(there, off, 0, avoid)
      if (!w.found) w = way(there, off, 1, avoid)
      no = !w.found
      left = w.left
      if (no && quiet) break
      last = follow(w.path, no ? () => true : there, tally)
      if (last.why === 'fell' || no) break
      if (last.why)
        avoid.add(`${Math.floor(last.at.x / 0.7)},${Math.floor(last.at.z / 0.7)},${Math.round(last.at.y * 2)}`)
    }
    const ok = !no && last.why !== 'fell' && there(c.pos)
    return {
      ok,
      ...tally,
      why: last.why,
      no,
      left: +Math.max(0, no ? left : off(c.pos)).toFixed(1),
      at: guide.own(c.pos),
      off: spec.tall < Math.abs(spec.y - c.pos.y) ? +(spec.y - c.pos.y).toFixed(1) : 0,
    }
  }
}
