import { Watcher } from './watchful.mjs'
import * as T from 'three'
import { runoff } from './runoff.mjs'
import { scenery } from './scenery.mjs'
import { pose } from './mesh.mjs'

const lookout = new T.Vector3()
export class Guardian {
  constructor(parent) {
    const root = (this.root = new T.Group())
    root.name = 'Watcher'
    parent.add(root)

    this.wet = runoff(parent)
    this.art = scenery(root, 'guardian', set => {
      this.neck = set.groups.get('throat')
      parent.add(this.neck)
      this.face = new Watcher(root, set)
    })
  }
  sync(head, t, welcome, deck, neck, arrival) {
    if (!this.art.set) return
    this.art.set.time.value = t
    if (arrival) this.wet(t)
    pose(this.root, head.p, head.q)
    this.neck.visible = this.root.visible
    pose(this.neck, neck.p, neck.q)

    lookout.set(16.8, 1, -53.34).applyQuaternion(deck.quaternion).add(deck.position)
    this.face.look(t, welcome, lookout)
  }
}
