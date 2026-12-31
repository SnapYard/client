import * as THREE from 'three'
import { COLORS } from '../../core/heroes.ts'

// The colors of a battle's spells, blows and sides.
export const TEAM = COLORS.map(c => new THREE.Color(c.hex))
export const FIRE = new THREE.Color(0xff7a1c),
  ICE = new THREE.Color(0x58dcff),
  GOLD = new THREE.Color(0xffc94a),
  RED = new THREE.Color(0xff3b22),
  GREEN = new THREE.Color(0x8fe06a)
