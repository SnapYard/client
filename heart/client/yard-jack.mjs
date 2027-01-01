import { Jack } from './library.mjs'
import { Preview } from './preview.mjs'
import { partIcon } from './marks.mjs'
import { fitIssue } from './yard-keeper.mjs'
import { footIssue, sightIssue, jawIssue } from '../sim/fit.mjs'
import { anatomy, blank, clamp, signature, UNIT } from '../sim/parts.mjs'
import { counts, kit, limits, materials, scaleNames, wingProfile } from '../sim/trials.mjs'
import { placeOnHeart } from '../sim/placement.mjs'
import { tire } from '../sim/fetch.mjs'
import { saddleFit } from '../sim/saddle.mjs'

const tray = kit(5)
const ranges = { mini: [0.8, 1.45], stride: [1.5, 3.8], fin: [1, 2.25], wing: [2.3, 7] }
export const supply = Object.entries(tray.limits).map(([id, stock]) => {
  const { n, label, desc } = materials[id]
  const [min, max] = ranges[id] || [0, 0]
  return { id, stock, label, desc, n, min, max, picture: partIcon(id) }
})
export { scaleNames, signature }
export const bodyLabel = d =>
  scaleNames[UNIT.indexOf(d.unit)] + ' · ' + d.cells.length + (d.cells.length === 1 ? ' piece' : ' pieces')
const bounds = d => limits(d, 5)
export class YardJack {
  constructor(stage, frame, book, body) {
    const renderer = stage.renderer
    this.book = book
    this.source = body
    this.jack = new Jack(body?.design || blank(), bounds)
    this.origin = signature(this.jack.design)
    const view = {
      scene: stage.scene,
      renderer,
      camera: stage.camera,
      canvas: renderer.domElement,
      frame,
      get w() {
        return Math.max(1, this.canvas.clientWidth)
      },
      get h() {
        return Math.max(1, this.canvas.clientHeight)
      },
      info: { expedition: true, green: true, people: [{ id: 0, inStep: book.who.inStep }] },
      reset() {},
    }
    // Take one soft exposure of the yard with the world camera. Editing
    // uses its own projection and never moves the builder's view.
    this.preview = new Preview(view, book.who, 0)
    view.camera = stage.camera.clone()
    this.preview.use(this.jack.design, true)
  }
  draw(t) {
    if (!this.preview.frame.clientWidth || !this.preview.frame.clientHeight) return
    this.preview.draw(t)
  }
  dispose() {
    this.preview.dispose()
  }
  zoom(factor) {
    this.preview.zoom = clamp(this.preview.zoom * factor, 0.23, 2.65)
  }
  turn(dx, dy) {
    this.preview.yaw += dx
    this.preview.pitch = clamp(this.preview.pitch + dy, -1.39, 1.39)
    this.clear()
  }
  flip() {
    this.preview.pitch = this.preview.pitch > 0 ? -0.26 : 1.14
    this.clear()
  }
  get bearing() {
    return this.preview.bearing
  }
  change(action) {
    const j = this.jack
    const error =
      action === 'undo'
        ? j.undo()
        : action === 'clear'
          ? j.use({ ...blank(), unit: j.design.unit }, 'New')
          : j.use({ ...j.design, unit: UNIT[action] }, j.label)
    if (!error) {
      if (action === 'clear') this.preview.faceFront()
      this.preview.use(j.design, true)
    }
    return error
  }
  clear() {
    this.preview.showDrop(null)
  }
  place(x, y, tool, n, commit = false, reverse = false) {
    const view = this.preview,
      d = this.jack.design,
      kind = materials[tool].kind
    const hit = view.hit(x, y, ['erase', 'rotate', 'leg', 'wing'].includes(kind))
    const proposal = placeOnHeart(d, 5, hit, tool, n, view.yaw, reverse)
    const error = typeof proposal === 'string' ? proposal : bounds(proposal.d)
    if (error) {
      view.showDrop(hit ? [hit.cell.x, hit.cell.y, hit.cell.z] : null, tool, n, false, true, d)
      return error
    }
    if (!commit) {
      view.showDrop(proposal.at, tool, n, false, false, tool === 'erase' ? d : proposal.d)
      return ''
    }
    if (signature(d) === signature(proposal.d)) return 'That joint is already this length.'
    const why = this.jack.use(proposal.d, this.jack.label)
    if (!why) {
      view.use(this.jack.design, false)
      view.flashAt(proposal.at, tool, n)
    }
    return why
  }
  get original() {
    // Undo restores the previous design's naming context as well.
    return this.jack.label === 'New' ? undefined : this.source
  }
  get design() {
    return this.jack.design
  }
  get dirty() {
    return this.origin !== signature(this.design)
  }
  get info() {
    const d = this.design,
      a = anatomy(d),
      trouble = fitIssue(d)
    const flight = wingProfile(a)
    const seat = a.seats.length ? saddleFit(a, d) : null
    const note =
      trouble ||
      footIssue(a) ||
      sightIssue(a) ||
      seat?.issue ||
      (a.wings.length && (seat?.advice || flight.advice)) ||
      (a.jaw && jawIssue(d, tire.radius)) ||
      (seat?.flies
        ? 'Ready to fly with a rider.'
        : seat
          ? 'Ready to ride on land.'
          : !a.jaw
            ? 'Add a jaw to bring back a wheel.'
            : 'Ready for a game of fetch.')
    const picks = counts(d)
    const stats = flight.lift >= 1.32 ? 'Flight' : flight.lift > 0 ? 'Glide' : 'Ground'
    return {
      picks,
      total: d.cells.length,
      budget: tray.budget,
      scale: UNIT.indexOf(d.unit),
      undo: !!this.jack.history.length,
      stats: a.mass.toFixed(1) + ' kg · ' + a.soles.length + (a.soles.length === 1 ? ' foot' : ' feet') + ' · ' + stats,
      note,
      trouble,
    }
  }
}
