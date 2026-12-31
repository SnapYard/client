import * as THREE from 'three'
import { NO_ROOFS } from '../../core/calm.ts'
import { waterHeight } from '../../core/water.ts'
import { buoys } from '../../core/engineering/channel.ts'
import { lantern } from '../../core/engineering/quay.ts'
import { sites } from '../../core/engineering/sites.ts'
import { type Foundry, group, site } from './foundry.ts'

function beam() {
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
 varying vec2 vUv;
 void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,
    fragmentShader: `
 varying vec2 vUv;
 void main(){
 float f=max(0.,1.-vUv.y);
 gl_FragColor=vec4(vec3(1.,.84,.46)*.25,f*f*.67);
 }`,
  })
  m.forceSinglePass = true
  const b = new THREE.Mesh(new THREE.CylinderGeometry(5.7, 1.06, 49, 24, 1, true), m)
  b.position.set(24.5, -4, 0)
  b.rotation.z = -1.732
  return b
}

export class Bay {
  private flash: THREE.Group
  private buoys: THREE.Group[] = []
  constructor(k: Foundry, scene: THREE.Scene) {
    const water = site(scene, sites.rescue)
    const f = (this.flash = group(water, lantern.x, lantern.y + 17.65, lantern.z))
    f.add(beam())
    for (const { x, z } of buoys) this.buoys.push(k.place(water, 'Buoy', x, 0, z))
  }
  update(t: number) {
    this.flash.rotation.y = t * 0.536
    for (const [i, b] of this.buoys.entries()) {
      b.position.y = waterHeight(sites.rescue.x - b.position.x, sites.rescue.z - b.position.z, t, NO_ROOFS) - 0.12
      b.rotation.z = 0.124 * Math.sin(2.13 * t + 3 * i)
      b.rotation.x = 0.086 * Math.sin(2.89 * t + 1.29 * i)
    }
  }
}
