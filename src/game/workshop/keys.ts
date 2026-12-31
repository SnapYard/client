import type { Workshop } from '../workshop.ts'

/** What each key does in the workshop. Says whether it was taken, so that it does nothing else. */
export function press(shop: Workshop, code: string) {
  if (code === 'Escape' || (shop.game.fly && (code === 'KeyQ' || code === 'KeyE'))) return false
  if (shop.tips) return true
  if (code === 'KeyM') {
    if (shop.scene === 'chart') shop.explore()
    else shop.map()
    return true
  }
  if (shop.scene === 'dispatch') {
    if (code === 'ArrowLeft' || code === 'KeyA') shop.tower(0)
    if (code === 'ArrowRight' || code === 'KeyD') shop.tower(1)
    if (/^(Digit|Numpad)[1-3]$/.test(code)) shop.route(Number(code.slice(-1)) - 1)
    return true
  }
  if (shop.jig) {
    if (code === 'KeyZ') shop.asking.change('undo')
    if (code === 'KeyY') shop.asking.change('redo')
    if (code === 'Enter') shop.testCart()
    if (code === 'KeyQ' || code === 'KeyE' || code === 'KeyR') {
      shop.game.builder.turn(code === 'KeyQ' ? -2 : 2)
      shop.game.board.show()
    }
    if (/^Digit[1-5]$/.test(code)) shop.game.toolbox.choose(Number(code[5]) - 1)
    return true
  }
  if (shop.open) {
    if (shop.scene === 'run' || shop.scene === 'review') {
      if (code === 'KeyR') shop.shot.follow()
      if (code === 'Equal' || code === 'Minus') shop.shot.zoom(code === 'Equal' ? -0.12 : 0.12, true)
      if (code.startsWith('Arrow')) {
        shop.shot.orbit(
          code === 'ArrowLeft' ? -15 : code === 'ArrowRight' ? 15 : 0,
          code === 'ArrowUp' ? 14 : code === 'ArrowDown' ? -14 : 0,
          true,
        )
      }
    }
    if (shop.scene === 'review') {
      if (code === 'Space' || code === 'Enter') shop.desk.viewer?.toggle()
      return true
    }
    if (code === 'KeyI' && shop.scene === 'edit') {
      shop.tips = true
      shop.redraw()
    }
    if (code === 'KeyZ' && shop.scene === 'edit') shop.asking.change('undo')
    if (code === 'Enter') {
      shop.desk.primary()
    }
    return true
  }
  if (!shop.game.fly && (code === 'KeyE' || code === 'KeyF') && shop.near) {
    if (shop.near === 'table') shop.map()
    else if (shop.near === 'home') shop.welcome()
    else if (shop.near === 'cranes') shop.cranes()
    else shop.visit(shop.near)
    return true
  }
  return !['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space', 'KeyO', 'KeyV'].includes(code)
}
