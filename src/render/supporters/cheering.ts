import * as T from 'three'
import { fanPrints } from './prints.ts'
import { GLSL } from './seated.ts'

const colorList = (list: number[]) => ({ value: list.map(v => new T.Color(v)) })

export class Cheering {
  clock = { value: 0 }
  wave = { value: new T.Vector2() }
  // Local x,z of the action, the side to cheer for and the size of the play.
  play = { value: new T.Vector4(0, 0, -1, 0) }
  // Time from impact on the track and location of the broken barrier.
  impact = { value: new T.Vector2(-10, 0) }
  reduced = { value: false }
  private inks = {
    faceInk: colorList([0xffbf8d, 0xe4985a, 0xae6040, 0x8d5036, 0xf4af73, 0x744330, 0xbf7649, 0xffcc9e]),
    hairInk: colorList([0x311e27, 0x542934, 0x201926, 0xfbc053, 0xa04424, 0x392338, 0x573320, 0x36202a]),
    baseInk: colorList([0x0c65da, 0xef3327, 0x086c99, 0xe53b20]),
    cuffInk: colorList([0x42defa, 0xffbf26, 0xffc027, 0x5ef9c4]),
    art: { value: fanPrints() },
  }
  material() {
    const m = new T.MeshLambertMaterial({ vertexColors: true })
    m.name = 'Supporters'
    m.customProgramCacheKey = () => m.name
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.inks, {
        standTime: this.clock,
        crest: this.wave,
        playAt: this.play,
        wallHit: this.impact,
        stillFans: this.reduced,
      })
      s.vertexShader =
        declarations +
        s.vertexShader
          .replace('#include <color_vertex>', dye)
          .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + movement)
          .replace('#include <begin_vertex>', '')
      s.fragmentShader =
        'uniform sampler2D art; varying vec4 sticker;\n' +
        s.fragmentShader.replace('#include <color_fragment>', paint).replace('#include <opaque_fragment>', bounce)
    }
    return m
  }
}

const declarations = /* glsl */ `
uniform float standTime;
uniform vec2 crest;
uniform vec4 playAt;
uniform vec2 wallHit;
uniform bool stillFans;
uniform vec3 faceInk[8], hairInk[8], baseInk[4], cuffInk[4];
attribute vec4 fan;
varying vec4 sticker;
mat2 rotateFan(float a) {
  float c=cos(a), s=sin(a);
  return mat2(c,s,-s,c);
}
`

// The alpha byte from supporters.py survives the same mesh packing as the rest of the island.
const dye = /* glsl */ `
  float code = floor(color.a * 255.0 + .5);
  int dye = int(mod(code, 16.0));
  int joint = int(floor(code / 16.0));
  int club = int(fan.z);
  float seed = fan.w / 255.;
  float beat = standTime * (2.9 + seed*1.5) + seed*39.;
  vec2 seat = instanceMatrix[3].xz;
  vec2 target = stillFans ? vec2(0.,club<2?0.:-31.) : playAt.xy;
  vec2 delta = target - seat;
  float proximity = 1. - smoothstep(7.,80.,length(delta));
  float favor = club>=2 || playAt.z == fan.z ? 1. : .16;
  float cheer = max(0., playAt.w - seed*.17) * favor * (.78 + .22*proximity);
  float groan = !stillFans && club<2 && playAt.z!=fan.z ? smoothstep(.58,.93,playAt.w)*seed : 0.;
  // A wave in the bowl and a shock wave out from each broken wall.
  float a = wallHit.x - .016*abs(seat.y+wallHit.y) - .039*(abs(seat.x)-10.) - .1*seed;
  float hit = sin(3.14159*clamp(a*.86,0.,1.));
  float wave = smoothstep(.942,.999,dot(normalize(seat*vec2(1.,.63)),crest));
  float excitement = stillFans ? 0. : min(1., cheer + hit + wave * .93);
  float lift = excitement * (.74 + .26 * sin(beat*1.7));
  float stand = smoothstep(.32,.80,excitement) * (.92+.08*sin(beat*1.7));
  vec3 skin = faceInk[int(fan.x)];
  vec3 shirt = instanceColor;
  vec3 base = baseInk[club];
  vec3 trim = cuffInk[club];
  vec3 tone = vec3(1.);
  if (dye==1 || dye==6) tone=shirt;
  else if (dye==2 || dye==10) tone=trim;
  else if (dye==3 || dye==4) tone=skin;
  else if (dye==5) tone=hairInk[int(fan.y)];
  else if (dye>=7) tone=base;
  vColor = vec4(color.rgb*tone,1.);
    float cell = -1.;
    vec2 uv0 = vec2(0.);
    float opacity = 1.;
    if (dye==4){
      cell = mod(fan.w,8.) + (excitement>.37 ? 8. : 0.);
      if(groan>.5 && mod(fan.w,8.)!=4. && mod(fan.w,8.)<6.) cell=22.+mod(fan.w,2.);
      uv0 = ${GLSL.face};
      opacity = smoothstep(.02,.122, position.z);
    } else if (dye==6) {
      cell = fan.w < 143. ? 16.+fan.z : 24.+mod(floor(fan.w*.125),4.);
      uv0 = ${GLSL.shirt};
      opacity = step(.1,position.z);
    } else if (dye==7){
      cell=16.+fan.z;
      uv0=${GLSL.badge};
    } else if (dye==9){
      cell=28.+fan.z;
      uv0=${GLSL.scarf};
    } else if (dye==10){
      cell=20.;
      uv0=${GLSL.foam};
      opacity=step(${GLSL.palm},position.z);
    } else if (dye==11){
      cell=club>=2 ? 21. : 16.+fan.z;
      uv0=${GLSL.flag};
    }
    sticker=vec4(uv0,cell,opacity);
`

const paint = /* glsl */ `
  vec3 ink = vColor.rgb;
  if (sticker.z>=0. && sticker.w>.01) {
    vec2 tile=vec2(mod(sticker.z,8.),3.-floor(sticker.z/8.));
    vec2 uv1=(tile+.5+clamp(sticker.xy,vec2(-.49),vec2(.49)))/vec2(8.,4.);
    vec4 pressed = texture2D(art,uv1);
    ink = mix(ink,pressed.rgb,pressed.a*sticker.w);
  }
  diffuseColor.rgb *= ink;
`

// Soft reflected light off the field and a thin glint along the molded plastic.
const bounce = /* glsl */ `
  float rim=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);
  outgoingLight+=diffuseColor.rgb*.185 + vec3(.055,.071,.091)*rim*rim*rim;
  #include <opaque_fragment>
`

const movement = /* glsl */ `
  vec3 transformed = position;
  float pulse = .5+.5*sin(beat);
  float side = joint==3 || joint==6 || joint==9 ? -1. : 1.;
  vec3 shoulder = ${GLSL.shoulder};
  if (joint==2) {
    // Eyes follow the action, including when the offense changes ends.
    vec2 right = normalize(instanceMatrix[0].xz);
    float yaw = clamp(dot(right,delta)/max(3.,length(delta)),-.74,.74);
    mat2 turn = rotateFan(-.82*yaw+.071*sin(beat*.51));
    transformed.xz = turn*transformed.xz;
    objectNormal.xz = turn*objectNormal.xz;
    mat2 nod = rotateFan(.038*sin(beat) + .14*proximity - .17*lift + .31*groan);
    transformed.yz = nod*(transformed.yz-${GLSL.neck})+${GLSL.neck};
    objectNormal.yz = nod*objectNormal.yz;
  }
  if(joint>=3 && joint!=8){
    vec3 p = transformed - shoulder;
    if (joint==6||joint==7){
      // The two hands meet over the lap at the same instant.
      float applause = .34+.36*sin(beat*1.4);
      mat2 clap = rotateFan(side*mix(applause,.73,max(stand,groan)));
      p.xz=clap*p.xz;
      objectNormal.xz=clap*objectNormal.xz;
    } else if(joint==10){
      mat2 waveFlag=rotateFan(.145*sin(beat*1.13));
      p.xy=waveFlag*p.xy;
      objectNormal.xy=waveFlag*objectNormal.xy;
    } else if(joint<5){
      mat2 fist = rotateFan(side*.144*(.44+excitement)*sin(beat+.45*side));
      p.xy=fist*p.xy;
      objectNormal.xy=fist*objectNormal.xy;
    }
    float swing = (.31+.49*pulse)*(1.-lift) - .055;
    if(joint==5) swing=.13+.06*pulse-.18*lift;
    if(joint==6||joint==7) swing=-.2*lift-.25+.63*groan; // below the chin: these arms are too short to clap over the head
    if(joint==9) swing=-.12+.075*pulse;
    if(joint==10) swing=.047+.10*pulse-.15*lift;
    if(joint==3||joint==4) swing+=groan*.68;
    mat2 raise = rotateFan(swing);
    p.yz = raise*p.yz;
    objectNormal.yz = raise*objectNormal.yz;
    transformed = shoulder+p;
    if(dye==11) transformed.z+=.041*sin(beat*1.9+position.x*13.)*max(0.,1.-position.x/${GLSL.pole});
  }
  // Pivot the thighs about the knees. Boots stay planted and the rest
  // of the figure rises by precisely the displacement of the hip.
  vec2 knee = ${GLSL.knee};
  mat2 rise = rotateFan(1.22*stand);
  if (joint==0){
    transformed.yz=knee+rise*(transformed.yz-knee);
    objectNormal.yz=rise*objectNormal.yz;
  }
  if(joint!=0 && joint!=8) {
    vec3 hip = ${GLSL.hip};
    vec3 p = transformed - hip;
    mat2 lean = rotateFan(.041 + .061*sin(.71*beat) + .061*proximity - .223*lift+.118*groan);
    p.yz=lean*p.yz;
    objectNormal.yz=lean*objectNormal.yz;
    mat2 sway = rotateFan((.031+.079*lift)*sin(.83*beat));
    p.xy=sway*p.xy;
    objectNormal.xy=sway*objectNormal.xy;
    transformed = p + hip;
    transformed.yz+=knee+rise*(hip.yz-knee)-hip.yz;
  }
`
