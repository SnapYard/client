import { GateNotice } from './gate-notice.ts'
import { FRAMED, pageWith } from '../discord/frame.ts'
import { Temple } from '../net/temple.ts'
import { band } from './party.ts'
import { mooring } from '../render/mooring.ts'
import type { Assets } from '../render/assets.ts'
import type { MaterialSet } from '../render/parts/finishes.ts'
import { playYard } from './realm.ts'
import { heartNews } from './heart-news.ts'
import { Traveler, type Needs as TravelerNeeds } from './traveler.ts'
import { Vector3 } from 'three'
import { slip } from '../core/terrain/offshore.ts'
import { carried } from '../core/person.ts'
import { dock, quay, landingSpot, type Sanctuary } from '../core/sanctuary.ts'
import { Headland } from '../render/sanctuary.ts'
import type { Sailing } from '../ui/sailing.ts'
import { words } from '../ui/device.ts'
import { el } from '../ui/dom.ts'
import type { Game } from './game.ts'
import { music, sound, ui, map, page, settings, visit, wardrobe } from './page.ts'
import { sameLook, type Look } from '../core/look.ts'
import { worn, type Worn } from '../render/dress.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'building'
    | 'clock'
    | 'driver'
    | 'eye'
    | 'firstSteps'
    | 'input'
    | 'save'
    | 'setBuilding'
    | 'showMap'
    | 'sim'
    | 'stage'
    | 'start'
    | 'together'
    | 'toolbox'
    | 'touch'
    | 'view'
    | 'voyage'
  >
> &
  Pick<Game, 'pitch' | 'playing' | 'yaw'>
/** And what its companion needs, which it only hands on. */
type Whole = Needs & TravelerNeeds

/** The sea stays in memory while the crew is below, including the player's boat. */
export class VoyageGate {
  readonly traveler: Traveler
  readonly temple: Temple
  private crossing = 0
  private g: Needs
  private readonly assets: Assets
  private readonly materials: MaterialSet
  private site: Sanctuary
  private mountain: Headland
  private glass?: HTMLIFrameElement
  private notice?: GateNotice
  private since = 0
  /** Whether the doors are opening for us: from then on, until we are inside, nothing else is to be pressed. */
  entering = false
  private inside = false
  private shortcut: boolean
  private greeted = false
  private returning = false
  constructor(g: Whole, site: Sanctuary, assets: Assets, materials: MaterialSet) {
    this.g = g
    this.temple = new Temple(g.together)
    this.assets = assets
    this.materials = materials
    this.traveler = new Traveler(g, site)
    this.site = site
    this.shortcut = import.meta.env?.DEV === true && new URL(location.href).searchParams.has('pier')
    this.mountain = new Headland(g.stage.scene, site)
    window.addEventListener('message', evt => {
      if (!this.glass || evt.origin !== location.origin || evt.source !== this.glass.contentWindow) return
      if (evt.data === 'at-sun-court') {
        this.received = true
        this.notice?.hide()
        if (this.inside) this.shareBoat()
      }
      if (evt.data === 'back-to-water' && !this.g.together.guest) this.return()
      if (evt.data === 'leave-visit' && this.g.together.guest) this.leave()
    })
  }
  arrive() {
    // Explicit playtest entry, in this private copy only. Do not pull anyone
    // out of a vehicle they saved in, or send a visitor ahead of the owner.
    if (!this.greeted) {
      this.greeted = true
      const g = this.g
      if (playYard && !g.together.guest) {
        if (g.building) g.setBuilding(false, false)
        map.track(false)
        ui.toast(words('Press I for Pip.', 'Tap the heart to play with Pip.'), 5)
        return
      }
    }
    if (!this.shortcut) return
    this.shortcut = false
    const g = this.g,
      c = g.sim.character
    if (g.together.shared || c.seat || carried(c)) return
    const p = quay(this.site)
    this.ashore(new Vector3(p.x - 1, p.y, p.z))
  }
  private ashore(point: Vector3) {
    const g = this.g,
      c = g.sim.character
    map.track(false)
    const p = landingSpot(this.site, point)
    g.sim.terrain.ensure(p.x, p.z, 15)
    c.teleport(new Vector3(p.x, p.y, p.z))
    g.yaw = c.yaw = -Math.PI / 2
    g.pitch = -0.121
    g.view.looked = g.clock
    if (g.building) g.setBuilding(false, false)
    g.voyage.forget()
  }
  stepOff() {
    const p = this.g.sim.character.pos.clone()
    return dock(this.site, p).gap < 6.8 && Math.abs(p.y - quay(this.site).y) < 5 ? () => this.ashore(p) : undefined
  }
  private berth() {
    const g = this.g,
      p = g.sim.character.pos
    const d = dock(this.site, p)
    if (!d.onDeck || d.along > 9.5) return
    let nearest,
      distance = 13.76
    for (const m of g.sim.vehicles.machines) {
      const seat = m.seat
      if (!seat || !m.marine.length || g.sim.taken(seat) || Math.abs(m.speed) > 4) continue
      const link = seat.links[0]
      if (g.sim.build.jacksOf(link).length) continue
      const at = g.sim.build.worldPose(link).pos
      const range = at.distanceTo(p)
      if (range < distance && dock(this.site, at).gap < 9.4) {
        nearest = seat
        distance = range
      }
    }
    return nearest
  }
  hint() {
    if (this.entering || this.glass) return ''
    const c = this.g.sim.character,
      d = dock(this.site, c.pos)
    if (c.swimming && d.inWater) return 'Climb onto pier'
    if (d.threshold && playYard) return 'Mountain gate'
    if (d.threshold) return this.g.together.guest ? 'Wait for the owner' : 'Enter ' + this.site.name
    if (this.berth()) return 'Board boat'
    return ''
  }
  use() {
    const g = this.g,
      c = g.sim.character,
      d = dock(this.site, c.pos)
    if (c.swimming && d.inWater) {
      this.ashore(c.pos)
      return true
    }
    if (!d.threshold) {
      const boat = this.berth()
      if (!boat) return false
      this.returning = true
      g.driver.enter(boat)
      const view = g.view.wheel(boat)
      g.yaw = view.yaw
      g.pitch = -0.323
      return true
    }
    if (playYard) {
      ui.toast('This is Pip’s play yard. Start the voyage to explore the mountain.')
      return true
    }
    if (this.entering || this.glass) return true
    if (g.together.guest) {
      ui.toast('The owner opens the gate for everyone.')
      return true
    }
    if (!this.mountain.ready) {
      ui.toast('The gate is still loading. Try again in a moment.')
      return true
    }
    map.track(false)
    if (g.building) g.setBuilding(false, false)
    g.toolbox.putAway()
    g.save()
    g.yaw = c.yaw = -Math.PI / 2
    g.pitch = 0.017
    g.view.looked = g.clock
    this.temple.cross(true)
    this.enter(true)
    this.since = 0
    this.clear()
    sound.tick()
    this.embed()
    return true
  }
  private enter(on: boolean) {
    this.entering = on
    // A guest who is still at the menu can press Start as the owner's doors open.
    ui.still(on && this.g.playing)
  }
  private clear() {
    const g = this.g
    g.input.keys.clear()
    g.input.buttons.fill(false)
    g.touch.drop()
  }
  // Reuse the clothes Green Isle already loaded, including those of visitors
  // joining after the doors closed. Only the equipped meshes cross into the
  // renderer. Sharing a wardrobe or requesting a second set of models is unnecessary.
  private outfits() {
    const party = this.g.together
    const ready = new Map<number, { source: Look; suit: { look: Look; parts: Worn[] } }>()
    const pending = new WeakSet<Look>()
    return (id: number) => {
      const look =
        id === party.myId ? wardrobe.look : (party.guest?.people.get(id)?.look ?? party.host?.guests.get(id)?.who.look)
      if (!look) return
      const previous = ready.get(id)
      if (previous?.source === look) return previous.suit
      if (previous && sameLook(previous.suit.look, look)) {
        previous.source = look
        return previous.suit
      }
      if (!this.assets.clothes.has(look)) {
        if (!pending.has(look)) {
          pending.add(look)
          void this.assets.clothes.ready([look])
        }
        return
      }
      const suit = { look: structuredClone(look), parts: worn(this.assets, look, true) }
      ready.set(id, { source: look, suit })
      return suit
    }
  }
  private embed() {
    const party = this.g.together
    this.crossing = this.temple.turn
    const child = new URL('./heart.html', document.baseURI)
    child.searchParams.set('complex', '')
    child.searchParams.set('ashore', '')
    if (!settings.sound) child.searchParams.set('quiet', '')
    const frame = (this.glass = el('iframe', { title: this.site.name, src: child.href, allow: 'autoplay; fullscreen' }))
    Object.assign(frame, {
      snapyardPassage: {
        ...this.temple.port(),
        invite: () => party.templeInvite(),
        framed: FRAMED,
        name: (id: number) => (id === party.myId ? visit?.name || page.name : party.nameOf(id)),
        outfit: this.outfits(),
      },
    })
    frame.style.cssText =
      'position:fixed;inset:0;width:100%;height:100%;max-width:none;border:0;z-index:999999;background:#12363d;opacity:0;pointer-events:none;transition:opacity .5s'
    this.notice = new GateNotice(!!party.guest, () => (party.guest ? this.leave() : this.return()))
    this.refused = false
    frame.onload = () => this.loaded(frame)
    document.body.append(frame, this.notice.root)
  }
  private received = false
  /** Nothing of ours is in the frame: the browser has put a page there that says why, or an empty one. */
  private refused = false
  /** A page has come into the frame, ours or the browser's own. Ours can load again, for a newer save or another try. */
  private loaded(frame: HTMLIFrameElement) {
    if (frame !== this.glass) return
    let ours: Window | null = null
    try {
      if (frame.contentDocument?.getElementById('play')) ours = frame.contentWindow
    } catch {
      // The browser's own page is none that we may look at.
    }
    this.refused = !ours
    ours?.addEventListener('pagehide', () => {
      if (frame !== this.glass) return
      this.received = false
      this.since = 0
    })
  }
  // The boat is still moving as the doorway opens. Take its shape from
  // the paused world, both on entry and when the frame reloads a newer save.
  private shareBoat() {
    const boat = mooring(this.g.sim, this.assets, this.materials, this.site)
    if (boat)
      this.glass?.contentWindow?.postMessage(boat, location.origin, [
        boat.xyz.buffer,
        boat.paint.buffer,
        boat.faces.buffer,
      ])
  }
  private launch() {
    const g = this.g,
      frame = this.glass
    if (!frame) return
    this.traveler.depart()
    this.inside = true
    this.enter(false)
    g.playing = false
    if (this.received) this.shareBoat()
    this.clear()
    g.input.releasePointer()
    sound.away(true)
    music?.away(true)
    frame.style.opacity = '1'
    frame.style.pointerEvents = 'auto'
    frame.contentWindow?.focus()
    this.since = 0
  }
  private leave() {
    if (band) band.leave()
    else location.href = pageWith()
  }
  /** Losing the host must expose the main game's existing leave/rejoin dialog. */
  closeVisit() {
    if (!this.glass) return
    this.crossing = 0
    this.glass?.remove()
    this.notice?.root.remove()
    this.glass = this.notice = undefined
    this.received = this.refused = this.inside = false
    this.enter(false)
    this.since = 0
    this.clear()
    sound.away(false)
    music?.away(false)
  }
  private return() {
    const g = this.g
    if (!this.glass) return
    this.temple.cross(false)
    this.closeVisit()
    const me = g.sim.character,
      q = quay(this.site)
    // A visitor can be holding a vehicle or riding when the owner enters.
    // Leave those seats intact. Bring walkers out side by side at the pier.
    if (!me.seat && !carried(me) && !g.driver.machine) {
      const z = q.z + [0, -1.65, 1.65, 0][g.together.myId]
      const x = q.x + (g.together.myId === 3 ? 6.7 : 8.7)
      g.sim.terrain.ensure(x, z, 15)
      me.teleport(new Vector3(x, q.y + 0.056, z))
      g.yaw = me.yaw = Math.PI / 2
      g.pitch = -0.18
    }
    g.view.looked = g.clock
    window.focus()
    g.start()
  }
  // The normal vehicle lesson goes on wherever the game goes on, in a boat too. It waits
  // on foot at the pier, where there is a boat to take, and while something here has the screen.
  get awayFromYard() {
    const g = this.g
    return !!(
      this.glass ||
      this.traveler.open ||
      g.sim.character.saddle ||
      (!g.driver.machine && g.voyage.pier()) ||
      dock(this.site, g.sim.character.pos).inWater
    )
  }
  /** `tracking` is whether it may be pointed at from afar. `point` in voyage.ts says when it is asked. */
  guide(compass: Sailing, tracking: boolean) {
    const g = this.g,
      c = g.sim.character,
      p = quay(this.site),
      d = dock(this.site, c.pos)
    const dx = p.x - c.pos.x,
      dz = p.z - c.pos.z
    if (d.onDeck) {
      if (!d.threshold) compass.set('Mountain gate', p.length - d.along, Math.atan2(p.length - d.along, -dz) + g.yaw)
      return true
    }
    const m = g.driver.machine,
      boat = !!m?.marine.length,
      home = g.sim.terrain.piers.find(o => !o.land)
    if (!boat || tracking) this.returning = false
    const speed = boat ? Math.abs(m?.speed ?? 0) : 0
    if (!boat && d.gap > 7 && (m || c.roost?.riding || g.firstSteps.teaching)) return false
    if (home) {
      const target = this.returning ? slip(home, true) : home
      const x = target.x - c.pos.x,
        z = target.z - c.pos.z,
        range = Math.hypot(x, z)
      const inland =
        tracking && !boat && !m?.aloft && !c.roost?.riding && Math.hypot(c.pos.x, c.pos.z) < 182 && range > 18
      if (inland || this.returning) {
        this.drawBearing(compass, home.name, x, z, speed)
        return true
      }
    }
    // Aim alongside the pier. A stopped boat may face out to sea.
    const x = boat ? dx + 4.48 : dx,
      z = boat ? dz + (p.width / 2 + 3.73) : dz
    const close = Math.hypot(x, z) < 32
    if (!tracking && (!close || (boat && d.gap > 7 && Math.cos(Math.atan2(x, -z) + g.yaw) < 0))) return false
    this.drawBearing(compass, close ? 'West pier' : this.site.name, x, z, speed)
    return true
  }
  private drawBearing(compass: Sailing, name: string, x: number, z: number, speed: number) {
    const r = Math.hypot(x, z)
    const slow = speed >= 4 && r < (speed * speed) / 17 + 10
    const angle = r < 3 && speed < 4 ? 0 : Math.atan2(x, -z) + this.g.yaw
    compass.set(slow ? words('Space to brake', 'Brake now') : name, r, angle)
  }
  private follow() {
    const g = this.g
    if (!g.together.guest || g.together.over) return
    if (!this.temple.inside) {
      if (this.glass) this.return()
      return
    }
    if (this.crossing === this.temple.turn) return
    if (this.glass) this.closeVisit()
    map.track(false)
    g.showMap(false)
    if (g.building) g.setBuilding(false, false)
    if (g.toolbox.held || g.toolbox.kit) g.toolbox.putAway()
    this.since = 0
    this.enter(true)
    this.clear()
    this.embed()
  }
  frame(dt: number) {
    this.follow()
    if (this.glass) {
      this.since += dt
      if (this.refused && this.inside) this.notice?.refused()
      else if (this.since > 9 && !this.received) this.notice?.slow()
      if (this.inside) {
        this.g.together.ashore(dt)
        return true
      }
      this.clear()
      if (this.since > 0.96 && (this.received || this.since > 1.5)) this.launch()
    }
    if (this.g.playing || this.mountain.ready) {
      const progress = Math.min(1, this.since / 0.95)
      this.mountain.update(this.g.sim.time, this.entering ? progress * progress * (3 - 2 * progress) : 0, this.g.eye)
    }
    this.traveler.show()
    heartNews(this.g, this.traveler, dt)
    return this.inside
  }
}
