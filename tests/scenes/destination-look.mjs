// Runs in the page, for the scene `destination`: the way there by water or over the sand, where to look from, and what is drawn.

/** Adds to `window.guide`, which `walker` has made. */
export function looker() {
  const { guide } = window,
    { land } = guide,
    { sim, input } = game,
    { terrain, physics } = sim,
    { rapier, byCollider } = sim.build,
    turn = a => Math.atan2(Math.sin(a), Math.cos(a)),
    LEVEL = { x: 0, y: 0, z: 0, w: 1 },
    eyeball = new rapier.Ball(0.2)

  // ---------------------------------------------------------------- by boat or worm
  const CELL = 2.8,
    ball = new rapier.Ball(2)
  /** Whether a boat floats free here, or a worm can go here. */
  const open = terrain.dry
    ? (x, z) => [-10, 0, 10].every(a => [-10, 0, 10].every(b => terrain.isSoft(x + a, z + b, true)))
    : (x, z) =>
        [-2.6, 0, 2.6].every(a => [-2.6, 0, 2.6].every(b => terrain.heightAt(x + a, z + b) < -1.3)) &&
        !physics.intersectionWithShape({ x, y: -0.1, z }, LEVEL, ball, 8, undefined, undefined, undefined, k => {
          const g = byCollider.get(k.handle)?.group
          return !g || g.fixed
        })
  /** How far every open place around here is from one of them, and the way back to it. */
  function flood(from, most = 340) {
    const at = v => Math.round(v / CELL),
      key = (i, j) => `${i},${j}`,
      first = { i: at(from.x), j: at(from.z), far: 0 },
      seen = new Map([[key(first.i, first.j), first]]),
      queue = [first]
    for (const p of queue)
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        const i = p.i + a,
          j = p.j + b,
          k = key(i, j)
        if (seen.has(k) || Math.max(Math.abs(i * CELL - land.x), Math.abs(j * CELL - land.z)) > most) continue
        if (!open(i * CELL, j * CELL)) continue
        const q = { i, j, far: p.far + Math.hypot(a, b) * CELL, from: p }
        seen.set(k, q)
        queue.push(q)
      }
    return { all: queue, at: p => seen.get(key(at(p.x), at(p.z))) }
  }
  const straight = (a, b) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1.5)
    for (let i = 1; i < n; i++) if (!open(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false
    return true
  }
  const spot = p => ({ x: p.i * CELL, z: p.j * CELL })
  /** The turns of the way over open water, or soft sand, from one place to another. Null when there is none. */
  guide.course = (from, to) => {
    guide.load()
    const f = flood(to),
      nearest = f.at(from) ?? f.all.reduce((a, b) => (off(b, from) < off(a, from) ? b : a))
    if (off(nearest, from) > 9) return null
    const line = []
    for (let p = nearest; p; p = p.from) line.push(spot(p))
    line.push({ x: to.x, z: to.z })
    const out = []
    for (let i = 0; i < line.length - 1;) {
      let k = line.length - 1
      while (k > i + 1 && !straight(line[i], line[k])) k--
      out.push(line[k])
      i = k
    }
    return out
  }
  const off = (p, q) => Math.hypot(p.i * CELL - q.x, p.j * CELL - q.z)
  /** A place some way off over open water, on the side that `toward` is, from which one can sail to `to`. */
  guide.offing = (to, toward, meters = 130) => {
    guide.load()
    const { all } = flood(to),
      far = all.filter(p => p.far > meters && p.far < meters + 25)
    if (!far.length) return null
    return spot(far.reduce((a, b) => (off(b, toward) < off(a, toward) ? b : a)))
  }
  /** Lifts the boat that we are at the wheel of to another place, pointing at `to`, as it stands in the water. */
  guide.shift = (x, z, to) => {
    const m = game.driver.machine,
      { pos, quat } = sim.build.worldPose(m.seat.links[0]),
      fore = pos.clone().set(0, 0, -1).applyQuaternion(quat),
      by = Math.atan2(x - to.x, z - to.z) - Math.atan2(-fore.x, -fore.z),
      spin = quat.clone().setFromAxisAngle(pos.clone().set(0, 1, 0), by)
    terrain.ensure(x, z, 60)
    for (const { body } of m.groups) {
      const t = body.translation(),
        r = body.rotation(),
        arm = pos.clone().set(t.x, t.y, t.z).sub(pos).applyQuaternion(spin)
      body.setTranslation({ x: x + arm.x, y: t.y, z: z + arm.z }, true)
      body.setRotation(spin.clone().multiply(quat.clone().set(r.x, r.y, r.z, r.w)), true)
      body.setLinvel({ x: 0, y: 0, z: 0 }, true)
      body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    }
    game.yaw = Math.atan2(x - to.x, z - to.z)
    game.pitch = -0.12
  }
  /** Steers a boat, or hauls a worm, from one turn to the next, slowly over the last `gentle` meters, until it is there or `done`. */
  guide.steer = (points, { gentle = 0, near = 4, done } = {}) => {
    const { keys } = input,
      hold = (key, on) => (on ? keys.add(key) : keys.delete(key)),
      ready = done && (() => guide.prompts().includes(done))
    let i = 0,
      best = Infinity,
      since = 0,
      why = 'late'
    guide.play(60 * 200, n => {
      const m = game.driver.machine,
        { perch } = sim.character
      if (!m && !perch) {
        why = 'thrown off'
        return true
      }
      if (n % 5 === 0 && ready?.()) {
        why = ''
        return true
      }
      const pose = m && sim.build.worldPose(m.seat.links[0]),
        p = m ? pose.pos : perch.worm.head,
        to = points[i],
        d = Math.hypot(to.x - p.x, to.z - p.z)
      if (d < near) {
        i++
        best = Infinity
        since = 0
        if (i < points.length) return false
        why = ''
        return true
      }
      if (d < best - 0.2) {
        best = d
        since = 0
      } else if (++since > 60 * 9) {
        why = 'stuck'
        return true
      }
      if (m) {
        const f = p.clone().set(0, 0, -1).applyQuaternion(pose.quat),
          a = turn(Math.atan2(to.z - p.z, to.x - p.x) - Math.atan2(f.z, f.x)),
          by = a + 0.8 * m.seat.links[0].group.body.angvel().y,
          left =
            d +
            points.slice(i + 1).reduce((s, q, k) => s + Math.hypot(q.x - points[i + k].x, q.z - points[i + k].z), 0),
          pace = Math.abs(a) > 0.7 ? 5 : left < gentle ? 4 : d < 14 ? 8 : 99
        hold('KeyW', m.speed < pace)
        hold('Space', m.speed > pace + 1.5)
        hold('KeyD', by > 0.04)
        hold('KeyA', by < -0.04)
      } else {
        const a = turn(Math.atan2(p.x - to.x, p.z - to.z) - perch.worm.yaw)
        hold('KeyA', a > 0.04)
        hold('KeyD', a < -0.04)
      }
      return false
    })
    for (const k of ['KeyW', 'KeyA', 'KeyD', 'Space']) keys.delete(k)
    const p = game.driver.machine
      ? sim.build.worldPose(game.driver.machine.seat.links[0]).pos
      : (sim.character.perch?.worm.head ?? sim.character.pos)
    return { ok: !why, why, at: guide.own(p) }
  }
  guide.halt = () => {
    input.keys.add('Space')
    guide.play(500, () => Math.abs(game.driver.machine?.speed ?? 0) < 0.4)
    input.keys.delete('Space')
    guide.play(5)
  }

  // ---------------------------------------------------------------- reading
  const shown = e => e && !e.hidden && e.offsetParent !== null
  guide.prompts = () =>
    [...document.querySelectorAll('.prompts > *')]
      .map(e => [...e.childNodes].map(n => n.textContent.trim()).join(' '))
      .join(' | ')
  guide.toast = () => {
    const e = document.querySelector('.toast')
    return shown(e) ? e.textContent.trim() : ''
  }
  /** Plays on until a prompt has these words in it, for so many seconds at most, and gives all that there was to read. */
  guide.await = (words, secs = 9) => {
    let seen = ''
    guide.play(secs * 60, n => {
      if (n % 5) return false
      const now = guide.prompts()
      if (now) seen = now
      return now.includes(words)
    })
    const now = guide.prompts()
    return { ok: now.includes(words), seen: now || seen }
  }

  // ---------------------------------------------------------------- looking
  /** Turns the figure's view to a point, or `aside` of it, so that the figure is not in front of it. */
  guide.face = ({ x, y, z }, aside = 0) => {
    const { pos } = sim.character
    game.yaw = Math.atan2(pos.x - x, pos.z - z) + aside
    game.pitch = Math.max(-0.7, Math.min(0.5, Math.atan2(y - pos.y - 1.5, Math.hypot(pos.x - x, pos.z - z))))
    game.view.looked = 1e9
  }
  /** Takes the camera off the figure, to see something `size` meters big from the side that the figure is on, with nothing in between. */
  guide.frame = ({ x, y, z }, size, side) => {
    const { pos } = sim.character,
      from = side ?? Math.atan2(pos.z - z, pos.x - x),
      turns = side === undefined ? [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.5, -2.5, Math.PI] : [0, 0.3, -0.3],
      // What is in a room is looked at from inside that room.
      room = side === undefined && size < 8 && guide.roomOf({ x, y, z })
    for (const far of size > 12 ? [1.7, 1.4, 1.1] : [2.6, 2, 1.5, 1.1])
      for (const up of [0.22, 0.5, 0.85, -0.25, -0.6])
        for (const by of turns) {
          const l = Math.max(1.6, size * far),
            a = from + by,
            eye = {
              x: x + Math.cos(a) * Math.cos(up) * l,
              y: y + Math.sin(up) * l,
              z: z + Math.sin(a) * Math.cos(up) * l,
            },
            clear = l - Math.min(size * 1.1, l * 0.75)
          if (eye.y < Math.max(terrain.dry ? -99 : 0, terrain.heightAt(eye.x, eye.z)) + 0.8) continue
          if (room && guide.roomOf(eye) !== room) continue
          if (Math.hypot(eye.x - pos.x, eye.y - pos.y - 1.2, eye.z - pos.z) < 2) continue
          const to = { x: (x - eye.x) / l, y: (y - eye.y) / l, z: (z - eye.z) / l }
          if (physics.castShape(eye, LEVEL, to, eyeball, 0, clear, true, 8)) continue
          game.fly = game.eye.clone().set(eye.x, eye.y, eye.z)
          game.yaw = Math.atan2(eye.x - x, eye.z - z)
          game.pitch = Math.atan2(y - eye.y, Math.hypot(eye.x - x, eye.z - z))
          game.view.looked = 1e9
          return true
        }
    return false
  }
  /** The middle of a landmark and how far it reaches from there, by the model that is drawn. Null when there is no model. */
  guide.extent = ({ kind, x, z }) => {
    const site = terrain.coast.find(s => s.key === kind && Math.hypot(s.x - x, s.z - z) < 0.1),
      meshes = game.world.coast?.batches.get(kind)?.[0]?.meshes
    if (!site || !meshes?.length) return null
    const lo = [Infinity, Infinity, Infinity],
      hi = lo.map(v => -v)
    for (const { geometry } of meshes) {
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      const { min, max } = geometry.boundingBox
      for (const [i, k] of ['x', 'y', 'z'].entries()) {
        lo[i] = Math.min(lo[i], min[k])
        hi[i] = Math.max(hi[i], max[k])
      }
    }
    const [mx, my, mz] = lo.map((v, i) => ((v + hi[i]) / 2) * site.scale),
      c = Math.cos(site.yaw),
      s = Math.sin(site.yaw)
    return {
      x: site.x + mx * c + mz * s,
      y: site.y + my,
      z: site.z - mx * s + mz * c,
      size: (Math.hypot(...lo.map((v, i) => hi[i] - v)) / 2) * site.scale,
    }
  }
  guide.back = () => {
    game.fly = null
    guide.play(3)
  }
  /** How bright the picture is on average, from 0 to 1. */
  guide.light = () => {
    game.stage.render(1 / 60)
    const gl = game.stage.renderer.getContext(),
      w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight,
      all = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, all)
    let sum = 0,
      n = 0
    for (let i = 0; i < all.length; i += 4 * 37) {
      sum += 0.2126 * all[i] + 0.7152 * all[i + 1] + 0.0722 * all[i + 2]
      n++
    }
    return +(sum / n / 255).toFixed(3)
  }

  // ---------------------------------------------------------------- what is drawn
  const key = what => `${land.spec.id}/${what}`,
    visible = o => {
      for (let p = o; p; p = p.parent) if (!p.visible) return false
      return true
    },
    solid = o => {
      let some = false
      o.traverse(m => (some ||= !!m.isMesh && !!m.geometry.attributes.position?.count))
      return some && visible(o)
    }
  /** Whether each kind of thing is in the picture that was drawn last, for a camera that is near it. */
  guide.drawn = {
    // A model has two sets of them: as it is in full, which may come after the start, and as it is from afar.
    site: ({ kind, x, z }) =>
      Object.values(game.world.coast?.batches.get(kind) ?? {}).some(b =>
        b?.meshes.some(m => {
          const { array } = m.instanceMatrix
          for (let i = 0; m.visible && i < m.count; i++)
            if (Math.hypot(array[i * 16 + 12] - x, array[i * 16 + 14] - z) < 0.1) return true
          return false
        }),
      ),
    find: id => {
      const f = land.spec.finds.find(q => q.id === id),
        r = game.world.finds?.relics.find(q => q.key === key(id))
      if (!r?.light.visible) return false
      return f.berth ? !!sim.berths.of(key(id))?.ship?.length : solid(r.prize)
    },
    door: id => {
      const s = game.world.doors?.slabs.find(q => q.door.key === key(id))
      return !!s && solid(s.slab)
    },
    person: id => {
      const e = game.voyage.folk.find(q => q.land === land && q.who.spec.id === id)
      return !!e && solid(e.figure.figure.root)
    },
    puzzle: id => {
      const wall = sim.puzzles.of(key(id)),
        // A hoist has a rail, and no wall.
        reach = Math.max(...(wall.spec.size ?? [wall.spec.rail])) * 0.35
      return [...sim.build.parts.values()].some(p => p.kept && p.links[0].pos.distanceTo(wall.at) < reach + 1)
    },
  }
}
