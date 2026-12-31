import * as THREE from 'three'

/** Finish the display and the PNG identically. Sample opposing depths so an inclined flat panel
 * doesn't get a shadow along its entire surface. This pass only runs when the camera moves. */
export function finish(frame: THREE.WebGLRenderTarget) {
  frame.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      image: { value: frame.texture },
      depth: { value: frame.depthTexture },
      clip: { value: new THREE.Vector2() },
    },
    vertexShader: `varying vec2 p;
      void main(){ p=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `varying vec2 p;
      uniform sampler2D image,depth;
      uniform vec2 clip;
      float z(vec2 pt) {
        float d=texture2D(depth,pt).r;
        #ifdef USE_REVERSED_DEPTH_BUFFER
          d=1.-d;
        #endif
        return clip.x*clip.y / mix(clip.y,clip.x,d);
      }
      void main(){
        vec3 paint=texture2D(image,p).rgb;
        vec2 size=vec2(textureSize(image,0));
        float here=z(p);
        float shade=0.;
        vec3 halo=vec3(0.);
        vec2 ray=vec2(1.,0.);
        for(int i=0;i<12;i++){
          float r=(float(i)+.75)/12.;
          vec2 offset=ray*(.0018+.023*r*r)*size.y/size;
          float a=(here-z(p+offset))/here;
          float b=(here-z(p-offset))/here;
          float lip=(a+b)*.5;
          shade+=smoothstep(.0004,.005,lip)*(1.-smoothstep(.011,.061,max(a,b)));
          vec3 bright=texture2D(image,p+offset).rgb;
          halo+=max(bright-.76,0.)*(1.-.54*r);
          ray=mat2(-.7374,.6755,-.6755,-.7374)*ray;
        }
        paint*=1.-min(.54,shade*.095);
        paint+=halo*.047;
        float edge=dot(p-.5,p-.5);
        paint*=1.-.47*edge;
        paint=mix(vec3(dot(paint,vec3(.2126,.7152,.0722))),paint,1.075);
        gl_FragColor=vec4(pow(max(paint,vec3(0.)),vec3(1.06,1.065,1.045)),1.);
        #include <colorspace_fragment>
      }`,
  })
}
