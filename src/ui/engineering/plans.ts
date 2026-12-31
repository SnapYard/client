import type { Project } from '../../core/engineering.ts'
import { contracts, cost, partsGoal } from '../../core/engineering/contracts.ts'
import { forceOf } from '../../core/engineering/air.ts'
import type { Job } from '../../core/engineering/sites.ts'
import { staff } from '../../core/engineering/crew.ts'
import { svg } from '../dom.ts'
import { text, icon, heading, tool, face, click, div, type Images } from './labels.ts'

const notes: Record<Job, string> = {
  delivery: 'Put a parcel over the rear wheels for grip. Add a spare part to earn another star.',
  jump: 'The meter measures the hardest 33 ms of landing. Aim to touch both axles down together. Over 34 g breaks the parcel.',
  bridge: 'Each gauge shows calculated beam stress as the truck moves. Yellow starts at 90%. A bay breaks above 100%.',
  climb: 'Weight over the drive wheels gives grip. Too much weight costs speed on the last steep slope.',
  egg: 'The canopy slows the fall. A longer leg gives the egg more time to stop. Uneven legs can tip it over.',
  derby:
    'Build speed between walls to snap the anchors. A lighter nose accelerates faster. Try ballast if the rear wheels spin.',
  lift: 'Lift must beat the weight of the load. Put lift on opposite corners and center the generator to stop it rolling.',
  rescue:
    'Extra power helps against the tide. The motors weigh down the stern, and Pip adds weight on the return trip.',
  flood: 'Spread the floats wide. To keep both edges dry, center the radio and watch the tilt when the waves start.',
}

const line = '#c9eaff',
  gold = '#ffd248',
  teal = '#77f1cd'
const path = (d: string, stroke = line, width = 3) =>
  '<path stroke="' + stroke + '" d="' + d + '" stroke-width="' + width + '"/>'
const box = (x: number, y: number, w: number, h: number, ink: string, fill = '#173d63') =>
  '<rect x="' +
  x +
  '" y="' +
  y +
  '" width="' +
  w +
  '" height="' +
  h +
  '" rx="4" fill="' +
  fill +
  '" stroke="' +
  ink +
  '"/>'
const ring = (x: number, y: number, r: number, ink: string) =>
  '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" stroke="' + ink + '" fill="#0b2a48"/>'
const arrow = (x: number, y: number, h: number) =>
  path(
    'M' + x + ' ' + y + 'v' + h + 'm-6 ' + (h < 0 ? 7 : -7) + ' 6 ' + (h < 0 ? -7 : 7) + ' 6 ' + (h < 0 ? 7 : -7),
    gold,
  )
const bridge = (d: number[]) => {
  let board = path('M8 95H49V66H8M312 95H271V66H312M30 77H8M291 77H312')
  for (let i = 0; i < 6; i++) {
    const x = 49 + 37 * i,
      kind = d[i],
      ink = kind ? teal : line
    board += box(x, 60, 36, 8, ink)
    if (kind >= 2) board += path('M' + x + ' 73h36', ink)
    if (kind === 3) board += path('M' + x + ' 60l9-14 10 14 8-14 9 14', ink)
    board += arrow(x + 18, 16, [9, 18, 25, 25, 18, 9][i])
  }
  return board
}

const wheels = (d: number[]) => {
  let body = path('M7 90H313M31 64L53 50L103 46L119 19H183L206 43L275 53L287 68H31Z', line)
  for (const [i, x] of [84, 228].entries()) {
    body += ring(x, 72, 18, d[2 * i + 2] ? teal : line) + ring(x, 72, 6, line)
    if (d[2 * i + 1] > 1) body += path('M' + (x + 25) + ' 52l7 4-14 4 14 4-14 4 7 4', gold)
  }
  if (d[0]) body += box([0, 175, 54, 216][d[0]], 37, 34, 18, teal, teal)
  return body + path('M261 34h45m-8-8 8 8-8 8', gold)
}
const drop = (d: number[]) => {
  let t = path('M110 21h100v63H110z', line)
  for (const [i, n] of d.slice(0, 4).entries()) {
    const x = i % 2 ? 210 : 110,
      y = i < 2 ? 22 : 84
    t += ring(x, y, 13, n ? teal : line)
    if (n) t += ring(x, y, 1 + n * 2.5, teal)
  }
  return t
}
const ship = (d: number[]) => {
  let t = path('M45 20H234L282 53L234 86H45ZM256 53H303M296 47l7 6-7 6')
  for (let i = 0; i < 2; i++) {
    const y = i ? 75 : 19
    t += box(65, y, d[i] === 1 ? 94 : 165, 11, d[i] ? teal : line, d[i] ? '#206f76' : '#173d63')
  }
  return t + path('M60 53H220', gold, 1)
}
function sketch(j: Job, d: number[]) {
  let pic = ''
  switch (j) {
    case 'bridge':
      pic = bridge(d)
      break
    case 'egg':
      pic =
        drop(d) +
        path('M144 54Q144 68 160 68Q176 68 176 54C176 30 144 30 144 54Z', gold) +
        path('M19 47A27 27 0 0 1 73 47Z M19 47L46 77 73 47M46 47V77', d[4] ? teal : line) +
        arrow(262, 83, -51)
      break
    case 'lift':
      pic = drop(d) + box([167, 149, 180][d[4]], 41, 22, 24, gold) + arrow(63, 76, -49) + arrow(258, 76, -49)
      break
    case 'rescue':
      pic = ship(d) + box(28, 30, 22, 18, gold) + box(28, 60, 22, 18, d[2] === 2 ? gold : line)
      break
    case 'flood':
      pic = ship(d) + box(142, [24, 54, 39][d[4]], 31, 28, gold)
      break
    default:
      pic = wheels(d)
  }
  const diagram = svg(pic)
  diagram.setAttribute('viewBox', '0 0 320 105')
  return div('rw-drawing', diagram)
}
function status(j: Job, d: number[]) {
  const n = d.slice(0, 4).filter(Boolean).length
  switch (j) {
    case 'bridge':
      return d.filter(Boolean).length + ' of 6 bays built'
    case 'egg':
      return n + ' of 4 feet fitted'
    case 'rescue':
      return [d[0], d[1], d[5]].filter(Boolean).length + ' floats  ·  ' + d[2] + ' motors'
    case 'flood':
      return n + ' floats  ·  Radio ' + ['right', 'left', 'centered'][d[4]]
    case 'lift':
      return d.slice(0, 4).reduce((a, i) => a + forceOf(i), 0) / 1000 + ' kN lift  ·  Need about 20 kN'
    default:
      return (
        ['No engine', 'Mid engine', 'Rear engine', 'Front engine'][d[0]] +
        '  ·  ' +
        [d[1], d[3]].filter(n => n > 1).length +
        ' sprung axles'
      )
  }
}
export function blueprint(a: Images, job: Job, p: Project, close: () => void, recall: () => void) {
  const { design: d, record } = p
  const c = contracts[job],
    freed = c.max - cost(job, d)
  const badge = (line: string) => div('rw-medal won', icon('star', 18), text(line))
  const page = div(
    'rw-card rw-plan',
    div(
      'rw-line',
      div('rw-byline', face(a, 0), text(staff[0].short + '’s notes')),
      tool('Close notes', 'close', close),
    ),
    heading(c.name),
    sketch(job, d),
    div('rw-status', text(status(job, d)), text(freed + ' pieces left')),
    div('rw-quote', notes[job]),
    div('rw-goals', badge(c.goal), badge(partsGoal(job)), badge(c.target)),
    record
      ? record.some((v, i) => v !== d[i])
        ? click(
            'rw-link',
            recall,
            icon('undo', 18),
            'Restore ' + p.stars + '★ build · ' + cost(job, record) + ' pieces',
          )
        : div('rw-small', icon('star', 20), text('You’re using your best build.'))
      : div(
          'rw-small',
          icon('kit', 20),
          text('Choose a mount, then fit a part. Remove returns the pieces to this kit. You can always test again.'),
        ),
    click('rw-primary', close, 'Back to the bench', icon('arrow', 19)),
  )
  page.setAttribute('role', 'dialog')
  page.ariaLabel = c.name + ' instructions'
  const fog = div('rw-fog', page)
  fog.onclick = e => {
    if (e.target === fog) close()
  }
  return fog
}
