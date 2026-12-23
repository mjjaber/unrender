// Post: one HDR target, quarter-size bloom, one composite pass. Kept small on purpose for weak GPUs.
import * as T from 'three';
import { FSQ_VS, U } from './shared.js';

export class Post {
  constructor(r) {
    this.r = r; this.scale = 1; this.samples = 0;
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new T.Scene();
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    this.quad = new T.Mesh(g); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const M = (fs, u) => new T.ShaderMaterial({ vertexShader: FSQ_VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    this.bright = M(/* glsl */`varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
      vec3 s(vec2 o){ return min(texture2D(t,vUv+o*px).rgb, vec3(6.)); }
      void main(){ vec3 c=(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.25; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(.28,1.0,l),1.); }`, { t: { value: null }, px: { value: new T.Vector2() } });
    this.blur = M(/* glsl */`varying vec2 vUv; uniform sampler2D t; uniform vec2 d;
      void main(){ vec3 c=texture2D(t,vUv).rgb*.227; c+=(texture2D(t,vUv+d*1.385).rgb+texture2D(t,vUv-d*1.385).rgb)*.316; c+=(texture2D(t,vUv+d*3.231).rgb+texture2D(t,vUv-d*3.231).rgb)*.0703; gl_FragColor=vec4(c,1.); }`, { t: { value: null }, d: { value: new T.Vector2() } });
    this.comp = M(/* glsl */`varying vec2 vUv; uniform sampler2D t,b1,b2; uniform float uTime,uFocus,uSpeed,uHurt,uGlitch,uFade,uAsp; 
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      // smooth edges: finds the direction of an edge from its neighbours and blurs along it, in display brightness so glare cannot leave steps
      vec3 tm(vec2 p){ vec3 c=min(texture2D(t,p).rgb,vec3(24.)); return c/(1.+max(c.r,max(c.g,c.b))); } float lm(vec3 c){ return dot(c,vec3(.32,.54,.14)); }
      vec3 smooth_(vec2 p){ vec2 px=1./vec2(textureSize(t,0)); vec3 M=tm(p); float m=lm(M), a=lm(tm(p-px)), b=lm(tm(p+vec2(px.x,-px.y))), c=lm(tm(p+vec2(-px.x,px.y))), d=lm(tm(p+px)), lo=min(m,min(min(a,b),min(c,d))), hi=max(m,max(max(a,b),max(c,d)));
        if(hi-lo>max(.018,hi*.09)){ vec2 g=vec2((c+d)-(a+b),(a+c)-(b+d)); g*=1./(min(abs(g.x),abs(g.y))+max((a+b+c+d)*.03,.006)); g=clamp(g,-8.,8.)*px; vec3 A=.5*(tm(p-g*.1667)+tm(p+g*.1667)), B=A*.5+.25*(tm(p-g*.5)+tm(p+g*.5)); float l=lm(B); M=l<lo||l>hi?A:B; }
        return M/max(1.-max(M.r,max(M.g,M.b)),.02); }
      void main(){
        vec2 uv=vUv, c=uv-.5; float r2=dot(c,c);
        if(uGlitch>.001){ float ln=floor(uv.y*42.); float k=step(1.-uGlitch*.55,h(vec2(ln,floor(uTime*24.)))); uv.x+=k*(h(vec2(ln,floor(uTime*24.)+3.))-.5)*.16*uGlitch; }
        float ab=(.010*uGlitch+.004*uFocus+.006*uSpeed)*(r2*4.); 
        vec3 col=smooth_(uv); if(ab>.0004){ col.r=mix(col.r,texture2D(t,uv+c*ab).r,min(1.,ab*900.)); col.b=mix(col.b,texture2D(t,uv-c*ab).b,min(1.,ab*900.)); }
        if(uSpeed>.02){ float k=smoothstep(.03,.42,r2)*uSpeed; vec3 a=vec3(0.); for(int i=1;i<=5;i++) a+=texture2D(t,uv-c*(float(i)*.022*k)).rgb; col=mix(col,a*.2,min(k*1.6,.85)); }
        vec3 bl=texture2D(b1,uv).rgb*.55+texture2D(b2,uv).rgb*.42; col+=bl;
        float l=dot(col,vec3(.35,.5,.25)); col=mix(col, l*vec3(.74,.95,1.08), uFocus*.45*(1.-smoothstep(.0,.5,col.r-max(col.g,col.b))));
        col=aces(col*1.28*uFade); 
        col*=1.-r2*(.72+uFocus*.9); col+=vec3(.55,.0,.01)*uHurt*smoothstep(.08,.5,r2);
        col=pow(col,vec3(1./2.2)); col+=(h(vUv*vec2(1920.,1080.)+fract(uTime)*91.)-.5)*.016*uFade;
        gl_FragColor=vec4(col,1.);
      }`, { t: { value: null }, b1: { value: null }, b2: { value: null }, uTime: U.uTime, uFocus: U.uFocus, uSpeed: { value: 0 }, uHurt: { value: 0 }, uGlitch: { value: 0 }, uFade: { value: 1 }, uAsp: { value: 1 } });
    this.u = this.comp.uniforms;
  }
  setSize(w, h, scale, samples) {
    const W = Math.max(2, Math.round(w * scale)), H = Math.max(2, Math.round(h * scale));
    if (this.rt && this.rt.width === W && this.rt.height === H && this.samples === samples) return;
    this.samples = samples; [this.rt, this.a1, this.b1, this.a2, this.b2].forEach(x => x?.dispose());
    const mk = (w, h, o = {}) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false, ...o });
    this.rt = mk(W, H, { depthBuffer: true, samples });
    const q = [Math.ceil(W / 4), Math.ceil(H / 4)], e = [Math.ceil(W / 12), Math.ceil(H / 12)];
    this.a1 = mk(...q); this.b1 = mk(...q); this.a2 = mk(...e); this.b2 = mk(...e);
  }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, camera) {
    const { r } = this; r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera);
    this.info = { calls: r.info.render.calls, tris: r.info.render.triangles };
    this.bright.uniforms.t.value = this.rt.texture; this.bright.uniforms.px.value.set(1 / this.rt.width, 1 / this.rt.height); this.pass(this.bright, this.a1);
    const bl = (s, d, x, y) => { this.blur.uniforms.t.value = s.texture; this.blur.uniforms.d.value.set(x, y); this.pass(this.blur, d); };
    bl(this.a1, this.b1, 1 / this.a1.width, 0); bl(this.b1, this.a1, 0, 1 / this.a1.height);
    bl(this.a1, this.a2, 1 / this.a2.width, 0); bl(this.a2, this.b2, 0, 1.2 / this.a2.height); bl(this.b2, this.a2, 1.8 / this.a2.width, 0);
    this.u.t.value = this.rt.texture; this.u.b1.value = this.a1.texture; this.u.b2.value = this.a2.texture; this.pass(this.comp, null);
  }
}
