import { ShaderMaterial, DoubleSide } from 'three'

/** A shallow door recess. Look down the lit square passage as the sun disk parts. */
export function recess() {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: { opening: { value: 0 }, clock: { value: 0 } },
    vertexShader: `
     varying vec2 windowXY;
     varying vec3 origin;
     void main(){
        vec3 delta=cameraPosition-(modelMatrix*vec4(0.,0.,0.,1.)).xyz;
        windowXY=uv;
        origin=vec3(dot(delta,modelMatrix[0].xyz)/6.32,dot(delta,modelMatrix[1].xyz)/6.6,max(.17,dot(delta,modelMatrix[2].xyz)*.156));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
    fragmentShader: `
     varying vec2 windowXY;
     varying vec3 origin;
     uniform float opening;
     uniform float clock;
     void main(){
       vec2 p=windowXY-.5;
       vec2 ray=(p-origin.xy)/origin.z;
       vec2 t=(sign(ray)*.5-p)/(ray+.00001);
       float z=clamp(min(t.x,t.y),0.,6.);
       vec2 hit=p+z*ray;
       bool wall=t.x<t.y;
       float side=wall?hit.y:hit.x;
       float across=abs(side);
       vec3 tile=mix(vec3(.011,.057,.065),vec3(.126,.277,.244),max(.0,ray.y+.56));
       vec3 brass=vec3(.64,.296,.079);
       vec3 gold=vec3(1.51,.831,.232);
       vec3 line=vec3(.65,1.36,1.124);
       float k=fract(z*1.2);
       float radius=abs(k-.5);
       if(!wall&&hit.y<0.)tile=mix(vec3(.318,.239,.171),tile,1.-smoothstep(.15,.17,across));
       if(across>.416)tile=brass;
       if(across>.43&&across<.451)tile=gold;
       if(radius>.4)tile=vec3(.017,.059,.063);
       if(radius>.46)tile=brass;
       if(radius>.476&&across<.394)tile=mix(gold,line,.82);
       if(wall){
         vec2 bead=vec2(side+.123,k-.5);
         if(abs(bead.x)*1.3+abs(bead.y)*.83<.129)tile=brass;
         if(abs(bead.x)*1.3+abs(bead.y)*.83<.096)tile=gold*1.965;
         tile+=vec3(.646,.416,.228)*exp(-dot(bead,bead)*26.);
       }
       float d=length(ray*vec2(.821,1.)+vec2(.0,.105));
       vec3 light=vec3(1.1,.946,.63);
       tile=mix(tile,light,smoothstep(.08,4.4,z)*.92);
       tile+=light*pow(max(0.,1.-d*.914),4.)*(.18+opening*.7);
       tile+=mix(vec3(.35,.44,.47),light,sin(clock)*.25+.75)*pow(opening,4.)*.21;
       gl_FragColor=vec4(tile,1.);
       #include <colorspace_fragment>
     }`,
  })
}
