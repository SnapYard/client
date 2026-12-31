// The physics, started, for whatever tests share. Only here: files that are loaded side by side would each start one of their own.
import RAPIER from '@dimforge/rapier3d-compat'

await RAPIER.init()
export default RAPIER
