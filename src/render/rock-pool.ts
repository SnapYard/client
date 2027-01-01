import { Mesh, PlaneGeometry, ShaderMaterial } from 'three'
import { WAVES, SWELL, WATER_LEVEL } from '../core/water.ts'

// Lace along the chin. Each vertex rides the same wave as a boat at that point.
// Cut out the center rather than reflecting or shading the whole sea again.
export function rockPool(time: { value: number }) {
  const waves = [...WAVES, ...SWELL].map(([a, x, z, k]) => `o.y+=${a}*sin(${x}*o.x+${z}*o.z+${k}*t);`).join('\n')
  const mesh = new Mesh(
    new PlaneGeometry(54, 68, 60, 68).rotateX(-Math.PI * 0.5),
    new ShaderMaterial({
      uniforms: { t: time },
      vertexShader: `
    varying vec2 p;
    uniform float t;
    void main(){
      vec4 o=modelMatrix*vec4(position,1.);
      p=position.xz;
      o.y=${WATER_LEVEL + 0.064};
      ${waves}
      gl_Position=projectionMatrix*viewMatrix*o;
    }`,
      fragmentShader: `
     uniform float t;
     varying vec2 p;
     float n(vec2 at){
       return .39*sin(at.x*1.317+sin(at.y*1.84))+.24*cos(at.y*.92+.71*sin(at.x*1.7))+
              .17*cos(at.x*4.36+at.y*3.64)+.15*sin(at.y*5.74-at.x*5.121);
     }
     void main(){
        vec2 at=abs(p+vec2(0.,7.5))-vec2(8.67,6.82);
        float d=length(max(at,vec2(0.)))+min(max(at.x,at.y),0.)-3.04;
        float neck=abs(p.x)-9.73;
        d=min(d,max(neck,3.4-p.y));
        float c=n(p+vec2(.27*t,-.42*t));
        float f=n(p*1.782+vec2(-.519*t,.38*t));
        float ring=.5+.5*sin(3.*d+c*2.1+.58*f-1.61*t);
        float depth=(.24+ring*.53+c*.26+f*.29)*smoothstep(-.5,1.,d);
        float alpha=(1.-smoothstep(1.,7.4,d))*smoothstep(.18,.95,depth)*(1.-smoothstep(23.,32.,p.y));
        gl_FragColor=vec4(vec3(.59,.92,.876),.64*alpha);
        #include <colorspace_fragment>
     }`,
      depthWrite: false,
      transparent: true,
    }),
  )
  mesh.renderOrder = 3
  return mesh
}
