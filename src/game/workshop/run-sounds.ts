import { sites, type Job } from '../../core/engineering/sites.ts'
import type { Run } from '../../core/engineering/test-rig.ts'
import { sound } from '../page.ts'

/** What a test run sounds like, from one stage of it to the next. */
export class RunSounds {
  private soundStage = 0
  private splash = false
  /** A run begins. */
  begin() {
    this.soundStage = 0
    this.splash = false
  }
  follow(job: Job, r: Run) {
    if (!this.splash && job === 'bridge' && r.stage && r.y + sites.bridge.y < 0.48) {
      this.splash = true
      if (!sound.tides?.workshop.bridge.here) sound.tides?.effect('plunge', 0.85)
    }
    if (r.stage !== this.soundStage) {
      this.soundStage = r.stage
      const fx = sound.tides?.workshop
      if (job === 'derby' && !fx?.effect('bricks', 0.64, 1.11 - 0.078 * r.stage)) sound.boom(1, 0.8)
      if (job === 'bridge' && !fx?.bridge.here && !fx?.effect('snap', 0.61)) sound.boom(1, 0.8)
      if (job === 'jump' && r.stage === 2 && !fx?.effect('landing', 0.55)) sound.thud(1, 0.78)
      if (job === 'lift' && !fx?.effect('landing', 0.46)) sound.thud(1, 0.66)
      if (job === 'egg' && !fx?.effect('suspension', 0.54)) sound.thud(1, 0.78)
      if (job === 'rescue' && !sound.tides?.effect('scoop', 0.94)) sound.horn()
    }
  }
  end(job: Job, r: Run) {
    if (r.pass) {
      if (!((job === 'flood' || job === 'rescue') && sound.tides?.effect('medal', 0.83))) sound.chord(true)
    } else sound.deny()
  }
}
