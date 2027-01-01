import * as T from 'three'
const dome = new T.SphereGeometry(1, 32, 16),
  water = new T.PlaneGeometry(1, 1)
const gradient = new T.ShaderMaterial({
  side: T.BackSide,
  depthWrite: false,
  vertexShader: `
 varying vec3 p;
 void main(){
   p=position;
   vec4 farPoint=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
   gl_Position=farPoint.xyww;
 }`,
  fragmentShader: `
 varying vec3 p;
 void main(){
   vec3 d=normalize(p);
   float u=smoothstep(-.065,.71,d.y);
   vec3 sky=mix(vec3(.997,.902,.704),vec3(.071,.447,.852),pow(u,.356));
   float sun=pow(max(0.,dot(d,normalize(vec3(-.687,.8,.346)))),14.);
   float high=pow(max(0.,dot(d,normalize(vec3(.5,.27,-.86)))),8.);
   sky+=sun*vec3(.69,.52,.26)+high*.062;
   gl_FragColor=vec4(sky,1.);
   #include <colorspace_fragment>
 }`,
})
export function horizon(parent, clock, y = -7) {
  const sky = new T.Mesh(dome, gradient)
  sky.frustumCulled = false
  sky.renderOrder = 1
  parent.add(sky)
  const m = new T.ShaderMaterial({
    uniforms: { clock },
    vertexShader: `
      varying vec3 pos;
      void main(){
       pos=(modelMatrix*vec4(position,1.)).xyz;
       gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: `
     varying vec3 pos; uniform float clock;
     void main(){
       float d=length(pos-cameraPosition);
       vec2 st=pos.xz;
       float u=sin(st.x*1.5+st.y*.8+clock*.8)+sin(st.y*2.4+sin(st.x*1.3)+clock*.86);
       float f=smoothstep(1.44,2.,u)*.437;
       vec3 sea=mix(vec3(.025,.362,.407),vec3(.089,.702,.765),u*.15+.5)+f;
       gl_FragColor=vec4(mix(sea,vec3(.965,.913,.756),smoothstep(33.,183.,d)),1.);
       #include <colorspace_fragment>
     }`,
    side: T.DoubleSide,
  })
  const plane = new T.Mesh(water, m)
  plane.rotation.x = -Math.PI / 2
  plane.scale.set(444, 444, 1)
  plane.position.y = y
  plane.userData.cleanup = () => m.dispose()
  parent.add(plane)
}
