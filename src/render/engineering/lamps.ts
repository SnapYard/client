import * as THREE from 'three'
import { patch, WORLD_VERTEX } from '../shaders.ts'
import { time } from '../fire.ts'

/** The moving firelight lies on top of the occlusion and lamp colors baked by Blender.
 * Both sides of the foundry use the same arrangement of work lights and furnaces. */
export function enamel(name: string, metalness: number, roughness: number) {
  const vertex = WORLD_VERTEX.replace(
    '#ifdef USE_INSTANCING',
    '#ifdef USE_BATCHING\n wp=batchingMatrix*wp;\n #endif\n #ifdef USE_INSTANCING',
  )
  const m = Object.assign(
    new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      metalness,
      roughness,
      clearcoat: 0.2,
      clearcoatRoughness: 0.27,
    }),
    { name },
  )
  return patch(m, 'works-' + name, s => {
    s.uniforms.uShopTime = time
    s.vertexShader =
      'varying vec3 vWorld;\n' +
      s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + vertex)
    s.fragmentShader =
      `varying vec3 vWorld; uniform float uShopTime;
 vec3 lamp(vec3 d, vec3 n, vec3 eye, vec3 albedo, vec3 tint){
 float a=dot(d,d)+.12;
 vec3 l=d*inversesqrt(a);
 float shine=pow(clamp(dot(n,normalize(eye+l)),0.,1.),32.);
 return (albedo*(max(0.,dot(l,n))+.115)+vec3(.411*shine))*tint/(1.+a);
 }
 ` +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
 vec3 at = vWorld-vec3(0.,2.52,-9.);
 if(abs(at.x)<7.2 && at.z> -8. && at.z<9.1 && at.y<12.){
 vec3 wn = inverseTransformDirection(normal,viewMatrix);
 vec3 sight=normalize(cameraPosition-vWorld);
 float x=at.x>=0.?1.:-1.;
 vec3 gold=vec3(1.,.49,.177);
 vec3 brass=vec3(1.,.69,.328);
 float room = (1.-smoothstep(6.,9.1,at.z))*(1.-smoothstep(5.79,7.15,abs(at.x)))*(1.-smoothstep(10.75,12.,at.y));
 vec3 albedo=diffuseColor.rgb;
 float flick=1.+.057*sin(uShopTime*7.+at.x*.19)+.043*sin(uShopTime*4.1);
 vec3 glow=lamp(vec3(3.64*x,2.42,-4.38)-at,wn,sight,albedo,12.*flick*gold);
 glow+=lamp(vec3(-3.64*x,2.42,-4.38)-at,wn,sight,albedo,5.*gold);
 glow+=lamp(vec3(2.72*x,4.64,6.4)-at,wn,sight,albedo,5.*brass);
 glow+=lamp(vec3(2.72*x,4.64,-.963)-at,wn,sight,albedo,6.*brass);
 glow+=lamp(vec3(0.,8.15,-4.22)-at,wn,sight,albedo,15.*brass);
 glow+=lamp(vec3(3.5*x,2.6,2.6)-at,wn,sight,albedo,3.7*gold);
 glow+=lamp(vec3(0.,3.7,-2.91)-at,wn,sight,albedo,4.1*brass);
 outgoingLight=mix(outgoingLight,outgoingLight*vec3(.53,.448,.435)+glow*.51,room);
 }
 #include <opaque_fragment>`,
      )
  })
}
