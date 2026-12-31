import { writeFile } from 'node:fs/promises'
import { EMOTES, MOVES } from '../../src/core/emotes.ts'
import { HEROES, RAIDERS } from '../../src/core/heroes.ts'
import { DESERT_OUTFITS, OUTFITS } from '../../src/core/look.ts'
import { faceShows } from '../../src/render/dress.ts'
import { SNAP } from '../../src/render/emotes.ts'
import { begin } from './help.mjs'

export async function emoteCast({ page, log }) {
  const cast = [...OUTFITS, ...DESERT_OUTFITS, ...HEROES, ...RAIDERS]
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await begin(page)
  await page.waitForFunction(() => game.sim.character.grounded)
  await page.evaluate(
    names => {
      game.stage.renderer.setAnimationLoop(null)
      const sheet = document.createElement('canvas')
      sheet.width = 228 + 192 * names.length
      sheet.height = 74 + 192 * 9
      const pen = sheet.getContext('2d')
      window.sheet = sheet
      window.drawRow = (n, name, canvases) => {
        pen.textAlign = 'center'
        pen.textBaseline = 'middle'
        if (!n) {
          pen.fillStyle = '#081f3f'
          pen.fillRect(0, 0, sheet.width, sheet.height)
          pen.fillStyle = '#ffcf28'
          pen.font = '32px "Lilita One"'
          ;['Snapyard', ...names].forEach((label, i) => pen.fillText(label, i ? 132 + 192 * i : 114, 37))
        }
        const y = 74 + n * 192
        pen.fillStyle = n % 2 ? '#193c63' : '#204c74'
        pen.fillRect(0, y, sheet.width, 192)
        pen.fillStyle = 'white'
        pen.font = '28px "Lilita One"'
        pen.fillText(name, 114, y + 96, 205)
        canvases.forEach((canvas, i) => pen.drawImage(canvas, 228 + 192 * i, y))
      }
    },
    MOVES.map(m => EMOTES[m].name),
  )
  for (const [i, { name, look }] of cast.entries()) {
    const n = i % 9
    const errors = await page.evaluate(
      async ({ look, name, n, snap, shows }) => {
        const g = game,
          s = g.sim,
          f = g.figure,
          prev = structuredClone(f.look),
          errors = []
        const parts = () =>
          f.batches.flatMap(b =>
            b.pieces.filter(p => p.slot === 'held' || p.slot === 'cord').map(p => b.mesh.getVisibleAt(p.id)),
          )
        const update = () => f.update(s.character, s, 1 / 60, 0, false, 0, 'play', 0)
        const poses = new Set()
        Object.assign(f.look, look)
        f.wear(f.look)
        update()
        const equipped = JSON.stringify(parts())
        g.emotes.open()
        for (let j = 0; j < 18 && document.querySelectorAll('.emote-wheel[open] canvas').length < 8; j++)
          await new Promise(requestAnimationFrame)
        const pics = [...document.querySelectorAll('.emote-wheel[open] canvas')]
        if (pics.length !== 8) throw Error('Missing previews for ' + name)
        window.drawRow(n, name, pics)
        document.querySelector('.emote-hub').click()
        for (const [i, [move, time]] of Object.entries(snap).entries()) {
          const c = pics[i],
            w = c.width,
            h = c.height,
            data = c.getContext('2d').getImageData(0, 0, w, h).data
          let visible = 0,
            edge = 0
          for (let a = 3; a < data.length; a += 4)
            if (data[a] > 40) {
              visible++
              const x = (a >> 2) % w,
                y = Math.floor((a >> 2) / w)
              if (!x || x === w - 1 || !y || y === h - 1) edge++
            }
          if (visible < 1300 || edge) errors.push([move, 'portrait', visible, edge])
          s.time = Math.ceil(s.time / 4) * 4 + 4
          g.together.do({ do: 'emote', move, yaw: 1.4, pitch: move === 'point' ? 0.3 : 0 })
          s.time += time
          update()
          if (!f.performance.active || f.face.visible !== shows || parts().some(Boolean)) errors.push([move, 'outfit'])
          if (!Object.values(f.bone).every(b => b.matrixWorld.elements.every(Number.isFinite)))
            errors.push([move, 'joints'])
          poses.add(
            f.bone.armR.quaternion
              .toArray()
              .map(x => x.toFixed(3))
              .join(),
          )
          if (move === 'dance') {
            // During the pivot the collision shape stays facing forward. The cape follows the dancer.
            s.time = Math.ceil(s.time / 16) * 16 + 13.5
            update()
            const body = f.body.matrixWorld.elements,
              facing = Math.atan2(body[8], body[10])
            if (Math.cos(facing - 1.4) > -0.999) errors.push([move, 'missed turn'])
            if (f.cape.mesh.visible && Math.cos(f.cape.heading - facing) < 0.999)
              errors.push([move, 'cape left behind'])
          }
          g.together.do({ do: 'emote', move: null, yaw: 0 })
          update()
          s.time += 0.35
          update()
          if (f.performance.active || JSON.stringify(parts()) !== equipped) errors.push([move, 'restore'])
        }
        if (poses.size !== 8 || JSON.stringify(look) !== JSON.stringify(f.look)) errors.push(['poses', poses.size])
        Object.assign(f.look, prev)
        return errors
      },
      { name, look, n, snap: SNAP, shows: faceShows(look) },
    )
    log(
      errors.length ? 'WRONG' : 'ok',
      name,
      errors.length ? JSON.stringify(errors) : 'all eight poses, portraits and gear',
    )
    if (n === 8 || i === cast.length - 1) {
      const jpeg = await page.evaluate(() => window.sheet.toDataURL('image/jpeg', 0.94).split(',')[1])
      await writeFile(
        new URL('../../shots/emoteCast-' + Math.ceil((i + 1) / 9) + '.jpg', import.meta.url),
        Buffer.from(jpeg, 'base64'),
      )
    }
  }
}

export const SCENES = { emoteCast }
