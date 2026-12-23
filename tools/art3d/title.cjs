// Renders the title art with three.js in headless Chrome: wide and tall title scenes, the 3D logo,
// the five planets and the space backdrop. Writes assets/art/*.webp.
// usage: node tools/art3d/title.cjs <folder with node_modules/three> <out dir> [only]
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = (() => { try { return require('playwright'); } catch { return require('/opt/npm-tools/node_modules/playwright'); } })();
const [,, LIB, OUT, ONLY = ''] = process.argv;
const HTML = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/":"/three/"}}</script><script type="module">
import * as THREE from 'three'; import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js'; import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { sprites, flying, aliens } from '/models.js';
const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
const NOISE = \`float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float f(vec3 p){float a=.5,s=0.;for(int i=0;i<7;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}\`;
const P = {
  vulkara: { sea: '#3a0f1c', low: '#7a2a20', high: '#c8683a', glow: '#ff7a1c', air: '#ff9a4a', lava: 1, seed: 3 },
  cryonis: { sea: '#1f4f9a', low: '#8fb8ee', high: '#f4faff', glow: '#bfe6ff', air: '#9fd0ff', lava: 0, seed: 11 },
  xythera: { sea: '#0f5a66', low: '#b8793a', high: '#e8bf74', glow: '#38e0ff', air: '#5fe6ff', lava: .55, seed: 21 },
  mycelion: { sea: '#3a1670', low: '#3f8a3a', high: '#a86ad0', glow: '#b6ff5a', air: '#b8ff7a', lava: .6, seed: 31 },
  noctyra: { sea: '#1a0a1e', low: '#4a1630', high: '#7a2a44', glow: '#ff2f4a', air: '#ff5a70', lava: .9, seed: 41 },
};
const C = s => new THREE.Color(s);
function planet(id, R, sun) {
  const p = P[id], g = new THREE.Group();
  const m = new THREE.ShaderMaterial({ uniforms: { sea: { value: C(p.sea) }, low: { value: C(p.low) }, high: { value: C(p.high) }, glow: { value: C(p.glow) }, air: { value: C(p.air) }, lava: { value: p.lava }, cloud: { value: p.cloud ?? .55 }, seed: { value: p.seed }, sun: { value: sun.clone().normalize() } },
    vertexShader: 'varying vec3 o;varying vec3 w;varying vec3 v;void main(){o=normalize(position);w=normalize(mat3(modelMatrix)*normal);vec4 q=modelMatrix*vec4(position,1.);v=normalize(cameraPosition-q.xyz);gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: NOISE + \`uniform vec3 sea,low,high,glow,air,sun;uniform float lava,seed,cloud;varying vec3 o,w,v;void main(){
      vec3 p=o*2.1+seed;float warp=f(p*1.3);float e=f(p+warp*1.4);float d=f(p*5.+warp);float land=smoothstep(.49,.53,e);
      vec3 c=mix(sea*(.7+.6*d),mix(low,high,smoothstep(.52,.72,e+d*.12)),land);
      float hh=f(p+warp*1.4+sun*.03);float bump=clamp((e-hh)*14.*land,-.5,.5);
      float cr=1.-abs(f(p*2.6+3.)-.5)*2.;float vein=smoothstep(.955,.995,cr)*lava;
      vec3 N=normalize(w);float l=dot(N,sun);float day=smoothstep(-.12,.55,l);float cl=smoothstep(.55,.75,f(p*1.7+vec3(e*2.,9.,0.)))*cloud*(1.-lava*.5);
      c=mix(c,vec3(1.),cl);c*=day*(1.25+bump)+.035;
      float spec=pow(max(0.,dot(reflect(-sun,N),v)),26.)*(1.-land)*.6*day;
      float rim=pow(1.-max(0.,dot(N,v)),3.);c+=air*rim*(.25+1.1*day)+glow*vein*(1.5-day*.6)+spec;gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}\` });
  g.add(new THREE.Mesh(new THREE.SphereGeometry(R, 128, 96), m));
  const halo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.16, 96, 64), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, uniforms: { air: { value: C(p.air) }, sun: { value: sun.clone().normalize() } },
    vertexShader: 'varying vec3 w;varying vec3 v;void main(){w=normalize(mat3(modelMatrix)*normal);vec4 q=modelMatrix*vec4(position,1.);v=normalize(cameraPosition-q.xyz);gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: 'uniform vec3 air,sun;varying vec3 w,v;void main(){float k=clamp(-dot(normalize(w),v),0.,1.);float a=pow(k*2.,2.4)*smoothstep(-.5,.7,dot(normalize(w),sun))*.55;gl_FragColor=vec4(air*a,a);}' }));
  g.add(halo); return g;
}
function sky(a, b, c) { // nebula + stars, full screen
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { a: { value: C(a) }, b: { value: C(b) }, c: { value: C(c) }, asp: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,.9999,1.);}',
    fragmentShader: NOISE + \`uniform vec3 a,b,c;uniform float asp;varying vec2 u;void main(){vec2 q=vec2(u.x*asp,u.y);vec3 p=vec3(q*2.2,1.7);float w=f(p);float e=f(p+w*1.8);float g=f(p*1.6+vec3(4.,w*2.,8.));
      vec3 col=a*(.5+.5*u.y);col+=b*pow(smoothstep(.38,.85,e),1.5)*1.3;col+=c*pow(smoothstep(.45,.85,g),2.)*.9;
      for(int k=0;k<3;k++){float s=70.+float(k)*85.;vec2 i=floor(q*s),t=fract(q*s)-.5;float r=h(vec3(i,float(k)+3.));if(r>.985){vec2 j=vec2(h(vec3(i,9.)),h(vec3(i,5.)))*.6-.3;float d=length(t-j);col+=mix(vec3(.7,.8,1.),vec3(1.,.85,.7),h(vec3(i,2.)))*smoothstep(.2,.0,d)*(r-.985)*75.;}}
      gl_FragColor=vec4(col,1.);\n#include <colorspace_fragment>\n}\` });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; q.renderOrder = -10; q.userData.sky = m; return q;
}
const out = (w, h) => r.domElement.toDataURL('image/png');
const rng = (s => () => (s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0, ((s ^ s >>> 13) >>> 0) / 4294967296))(77);
function lights(sc, sun) {
  sc.environment = env; sc.environmentIntensity = 0.4;
  const k = new THREE.DirectionalLight('#ffd9a8', 3.6); k.position.copy(sun).multiplyScalar(40); k.castShadow = true; k.shadow.mapSize.set(4096, 4096); Object.assign(k.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, far: 120 }); k.shadow.bias = -0.0004; k.shadow.normalBias = 0.03; k.shadow.radius = 4;
  const rim = new THREE.DirectionalLight('#a06bff', 2.4); rim.position.set(-14, 8, -20); const f = new THREE.DirectionalLight('#45c8ff', 0.8); f.position.set(-10, 4, 16);
  sc.add(k, rim, f, new THREE.HemisphereLight('#c9b8ff', '#4a2038', 0.75));
}
window.names = { sprites: Object.keys(sprites), aliens: Object.keys(aliens), flying: Object.keys(flying) };
window.shots = {
  async planet(id) { r.setSize(360, 360); const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, .1, 100); cam.position.z = 6; sc.add(planet(id, 1, new THREE.Vector3(-.75, .62, .75))); r.render(sc, cam); return out(); },
  async space() { r.setSize(1600, 900); const sc = new THREE.Scene(), s = sky('#0a0716', '#3a1a6a', '#12405e'); s.userData.sky.uniforms.asp.value = 16 / 9; sc.add(s); r.render(sc, new THREE.PerspectiveCamera()); return out(); },
  async logo() {
    r.setSize(1400, 460); const font = await new FontLoader().loadAsync('/three/examples/fonts/helvetiker_bold.typeface.json');
    const sc = new THREE.Scene(); lights(sc, new THREE.Vector3(-.4, .75, .8)); sc.environmentIntensity = .5; sc.children.forEach(l => { if (l.isLight) l.intensity *= .55; }); const cam = new THREE.PerspectiveCamera(20, 1400 / 460, .1, 100);
    const gold = new THREE.MeshStandardMaterial({ color: '#ffab1f', metalness: .55, roughness: .34 }), side = new THREE.MeshStandardMaterial({ color: '#a04818', metalness: .6, roughness: .4 }), cy = new THREE.MeshStandardMaterial({ color: '#18b8f0', emissive: '#0a86c0', emissiveIntensity: .5, metalness: .3, roughness: .35 }), cs = new THREE.MeshStandardMaterial({ color: '#123a66' });
    const word = (t, size, y, gap, mats, d) => { let x = 0; const g = new THREE.Group(); for (const ch of t) { if (ch === ' ') { x += size * .6; continue; } const geo = new TextGeometry(ch, { font, size, depth: d, height: d, curveSegments: 14, bevelEnabled: true, bevelThickness: size * .05, bevelSize: size * .035, bevelSegments: 4 }); geo.computeBoundingBox(); const b = geo.boundingBox, m = new THREE.Mesh(geo, mats); m.position.x = x - b.min.x; m.castShadow = m.receiveShadow = true; g.add(m); x += b.max.x - b.min.x + gap; } g.position.set(-(x - gap) / 2, y, 0); return g; };
    const a = new THREE.Group(); a.add(word('DOMINION', 1.5, .25, .2, [gold, side], .5), word('FIRST CONTACT', .56, -.95, .2, [cy, cs], .2)); a.rotation.x = -.16; sc.add(a);
    cam.position.set(0, -.2, 11.6); cam.lookAt(0, .32, 0); r.render(sc, cam); return out(); },
  // The original cover in 3D: red giant behind three obelisks, brick pyramids, snowy ridge, lava plain.
  async scene(tall) {
    const W = tall ? 1000 : 1920, H = tall ? 1700 : 1080; r.setSize(W, H); const sc = new THREE.Scene(), sun = new THREE.Vector3(-.62, .5, .42).normalize();
    const s = sky('#0a0618', '#5a2a9a', '#2a1a6a'); s.userData.sky.uniforms.asp.value = W / H; sc.add(s);
    sc.environment = env; sc.environmentIntensity = .16; sc.fog = new THREE.Fog('#3a1626', 40, 210);
    const k = new THREE.DirectionalLight('#ffb27a', 2.5); k.position.copy(sun).multiplyScalar(70); k.castShadow = true; k.shadow.mapSize.set(4096, 4096); Object.assign(k.shadow.camera, { left: -48, right: 48, top: 40, bottom: -40, far: 180 }); k.shadow.bias = -.0005; k.shadow.normalBias = .05; k.shadow.radius = 3;
    const rim = new THREE.DirectionalLight('#8a6bff', 1.1); rim.position.set(20, 10, -30); sc.add(k, rim, new THREE.HemisphereLight('#6a5aa8', '#5a1c0a', .5));
    const cam = new THREE.PerspectiveCamera(tall ? 50 : 38, W / H, .1, 900); cam.position.set(0, 7, 30); cam.lookAt(0, tall ? 2 : 7.6, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    // Put something at a screen position (0..1) and distance
    const at = (u, v, d) => { const p = new THREE.Vector3(u * 2 - 1, 1 - v * 2, .5).unproject(cam).sub(cam.position).normalize(); return p.multiplyScalar(d).add(cam.position); };
    const L = new THREE.Vector3(-.6, .55, .6);
    const orb = (o, u, v, d) => { o.position.copy(at(u, v, d)); sc.add(o); return o; };
    Object.assign(P, { giant: { sea: '#7a1206', low: '#c8320e', high: '#ff8a3a', glow: '#ffb040', air: '#ff5a1a', lava: .3, cloud: .06, seed: 4.4 }, rust: { sea: '#4a1c0c', low: '#a0522a', high: '#e8a060', glow: '#000', air: '#c07040', lava: 0, cloud: .08, seed: 8 }, ringed: { sea: '#6a1810', low: '#b83a24', high: '#f08a5a', glow: '#000', air: '#e06040', lava: 0, cloud: .1, seed: 12 } });
    const D = 420, unit = Math.tan(cam.fov * Math.PI / 360) * D * 2; // screen height at D
    const gp0 = tall ? [.3, .17, .125] : [.2, .27, .205];
    const giant = orb(planet('giant', unit * gp0[2], L), gp0[0], gp0[1], D); giant.rotation.y = .6;
    const cor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;void main(){float d=length(u);float a=pow(max(0.,1.-d),2.2)*1.5;gl_FragColor=vec4(vec3(1.,.28,.07)*a,a);}' })); cor.scale.setScalar(unit * gp0[2] * 4.6); cor.position.copy(at(gp0[0], gp0[1], D + 60)); cor.quaternion.copy(cam.quaternion); sc.add(cor);
    orb(planet('rust', unit * (tall ? .035 : .062), L), tall ? .7 : .585, tall ? .09 : .14, D);
    const rg = orb(planet('ringed', unit * (tall ? .032 : .055), L), tall ? .84 : .885, tall ? .235 : .37, D); const rr = unit * (tall ? .032 : .055);
    const ringG = new THREE.RingGeometry(rr * 1.35, rr * 2.2, 128, 1), rp = ringG.attributes.position, rc = []; for (let i = 0; i < rp.count; i++) { const q = Math.hypot(rp.getX(i), rp.getY(i)) / rr; const c = C(q > 1.8 ? '#8a5a3a' : '#e8b080'); rc.push(c.r, c.g, c.b); }
    const ring = new THREE.Mesh(ringG, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { R: { value: rr } }, vertexShader: 'varying float q;void main(){q=length(position.xy);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float R;varying float q;void main(){float t=q/R;float b=.6+.4*sin(t*16.);float gap=smoothstep(.02,.05,abs(t-1.82));vec3 c=mix(vec3(.55,.3,.18),vec3(.95,.72,.5),b);gl_FragColor=vec4(c,(.55+.4*b)*gap);}' })); ring.rotation.set(-1.28, .22, 0); rg.add(ring);
    // ---- noise for the ground (same everywhere) ----
    const h2 = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
    const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; };
    const fb = (x, y, o = 5) => { let a = .5, t = 0; for (let i = 0; i < o; i++) { t += a * vn(x, y); x = x * 2.03 + 17; y = y * 2.03 + 9; a *= .5; } return t; };
    const pools = tall ? [[-5.5, 6, 3], [6, 12, 3.4], [-1, -4, 1.9]] : [[-11.5, 6.5, 3.7], [4.6, 14.4, 3.6], [-4.6, -5, 2.1], [19, 4, 2.3]];
    const hgt = (x, z) => { let y = (fb(x * .09 + 40, z * .09 + 20) - .5) * 2.6 + (fb(x * .5, z * .5, 3) - .5) * .35; for (const [px, pz, R] of pools) { const d = Math.hypot(x - px, z - pz) / R; if (d < 1.7) { const t = Math.min(1, Math.max(0, (d - 1) / .7)); y = (d < 1 ? -.55 : -.55 + (.95 * Math.sin(Math.min(1, (d - 1) / .32) * Math.PI / 2)) * (1 - t) + 0) * (1 - t) + y * t; } } return y; };
    // ---- lava plain: cracks glow, frost lies in the hollows ----
    const gg = new THREE.PlaneGeometry(220, 130, 700, 430); gg.rotateX(-Math.PI / 2); gg.translate(0, 0, -36); const gp = gg.attributes.position; for (let i = 0; i < gp.count; i++) gp.setY(i, hgt(gp.getX(i), gp.getZ(i))); gg.computeVertexNormals();
    const gm = new THREE.MeshStandardMaterial({ roughness: .92, color: '#ffffff' });
    gm.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\\nvW=position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\\nvarying vec3 vW;' + NOISE + \`
        float cell(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 o=vec2(h(vec3(i+g,1.)),h(vec3(i+g,2.)));float d=length(g+o-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}return b-a;}
        float gCrack,gFrost;\`).replace('#include <color_fragment>', \`
        vec2 q=vW.xz; vec2 wq=q*.16+vec2(f(vec3(q*.35,1.)),f(vec3(q*.35,6.)))*1.5; float e=cell(wq); float mask=smoothstep(.4,.56,f(vec3(q*.07,12.)));
        gCrack=(1.-smoothstep(.0,.05,e))*mask; float edge=(1.-smoothstep(.0,.16,e))*mask;
        float n1=f(vec3(q*.3,3.)),n2=f(vec3(q*1.6,8.)); vec3 c=mix(vec3(.10,.025,.012),vec3(.36,.11,.035),smoothstep(.3,.7,n1)); c*=.55+.9*n2; c=mix(c,vec3(.05,.015,.01),edge*.75);
        gFrost=smoothstep(.6,.67,f(vec3(q*.17,21.))+n2*.12-.05)*(1.-edge); c=mix(c,vec3(.46,.44,.62),gFrost*.75); diffuseColor.rgb=c;\`).replace('#include <emissivemap_fragment>', \`float hot=gCrack*(.6+.8*f(vec3(vW.xz*.8,5.))); totalEmissiveRadiance+=mix(vec3(1.,.1,.005),vec3(1.,.42,.05),smoothstep(.45,1.1,hot))*hot*1.5;\`); };
    const ground = new THREE.Mesh(gg, gm); ground.receiveShadow = ground.castShadow = true; sc.add(ground);
    // ---- lava pools ----
    for (const [x, z, R] of pools) { const m = new THREE.Mesh(new THREE.CircleGeometry(R * 1.12, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}', fragmentShader: NOISE + 'varying vec3 p;void main(){vec2 q=p.xz;float w=f(vec3(q*.7,2.));float n=f(vec3(q*1.1+w*2.2,4.));float crust=smoothstep(.47,.58,f(vec3(q*1.7+w,9.)));vec3 c=mix(vec3(1.,.2,.01),vec3(1.,.66,.14),smoothstep(.36,.66,n))*1.05;c=mix(c,vec3(.32,.05,.02),crust*.75);gl_FragColor=vec4(c,1.);\\n#include <colorspace_fragment>\\n}' })); m.position.set(x, -.22, z); sc.add(m); const l = new THREE.PointLight('#ff6a1a', 26 * R, R * 4, 1.8); l.position.set(x, 1.3, z); sc.add(l); }
    // ---- snowy ridge ----
    const rg2 = new THREE.PlaneGeometry(340, 60, 520, 90); rg2.rotateX(-Math.PI / 2); rg2.translate(0, 0, -118); const mp = rg2.attributes.position, mc = [], rock = C('#2c2140'), rock2 = C('#54406e'), snow = C('#a9a0d0'), tc = new THREE.Color();
    for (let i = 0; i < mp.count; i++) { const x = mp.getX(i), z = mp.getZ(i), t = 1 - Math.min(1, Math.abs(z + 122) / 27), rid = 1 - Math.abs(fb(x * .035 + 3, z * .05 + 7) * 2 - 1); const y = Math.pow(t, .8) * (5 + rid * rid * 18 + (fb(x * .22, z * .22) - .5) * 8) - 2; mp.setY(i, y); const sn = Math.min(1, Math.max(0, (y - 11 + (fb(x * .3, z * .3 + 50) - .5) * 14) / 3)); tc.copy(rock).lerp(rock2, fb(x * .1, z * .12)).lerp(snow, sn); mc.push(tc.r, tc.g, tc.b); }
    rg2.setAttribute('color', new THREE.Float32BufferAttribute(mc, 3)); rg2.computeVertexNormals(); const rm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, fog: false }); sc.add(new THREE.Mesh(rg2, rm));
    const put = (o, x, z, ry = 0, dy = 0) => { o.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); o.position.set(x, hgt(x, z) + dy, z); o.rotation.y = ry; sc.add(o); return o; };
    // ---- obelisks: tapered shaft, gold-lit cap, carved bands, stepped foot ----
    const stone = new THREE.MeshStandardMaterial({ color: '#d8ab7c', roughness: .7, flatShading: true }), stoneD = new THREE.MeshStandardMaterial({ color: '#9a6a48', roughness: .8, flatShading: true }), glyph = new THREE.MeshStandardMaterial({ color: '#ff8a2a', emissive: '#ff6a14', emissiveIntensity: 1.6 });
    const obelisk = hh => { const g = new THREE.Group(), add = (geo, m, y) => { const q = new THREE.Mesh(geo, m); q.position.y = y; g.add(q); return q; }; const pr = (a, b, hgt2) => new THREE.CylinderGeometry(a * .7071, b * .7071, hgt2, 4, 1).rotateY(Math.PI / 4);
      add(pr(2.5, 2.8, .7), stoneD, .1); add(pr(1.95, 2.1, .55), stone, .7); add(pr(1.02, 1.5, hh), stone, .9 + hh / 2); add(pr(.02, 1.02, 1.5), stone, .9 + hh + .75); add(pr(1.14, 1.14, .16), stoneD, .9 + hh); add(pr(1.5, 1.54, .16), stoneD, .9 + hh * .12);
      for (let i = 0; i < 7; i++) { const y = .9 + hh * (.24 + i * .095), w = .75 - (y / hh) * .24; const q = add(new THREE.BoxGeometry(i % 2 ? .16 : .4, i % 3 ? .1 : .3, .06), glyph, y); q.position.z = w; } return g; };
    const obs = tall ? [[-8.2, -9, 12], [-4.6, -11, 15], [-.9, -9.5, 11]] : [[-23.5, -11, 13.4], [-18.3, -13.5, 17], [-12.2, -11.5, 12.6]];
    obs.forEach(([x, z, hh], i) => put(obelisk(hh), x, z, .5 + i * .06, -.4));
    // ---- brick pyramids: real courses of blocks ----
    const brick = (half, rows) => { const g = new THREE.Group(), step = half / rows, hh = step * 1.42, geo = new THREE.BoxGeometry(1, 1, 1), n = []; const col = ['#c9532a', '#b84a24', '#d8683a', '#a8401e'];
      for (let k = 0; k < rows; k++) { const R = half - k * step, cnt = Math.max(1, Math.round(R * 2 / 1.25)), w = R * 2 / cnt; for (let side = 0; side < 4; side++) for (let i = 0; i < cnt; i++) n.push([side, -R + w * (i + .5) + (k % 2 && cnt > 1 ? 0 : 0), k * hh + hh / 2, R - step * .75, w]); }
      const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: .82 }), n.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), c = new THREE.Color(); n.forEach(([side, a, y, d, w], i) => { q.setFromAxisAngle(up, side * Math.PI / 2); v.set(a, y, d).applyAxisAngle(up, side * Math.PI / 2); m.compose(v, q, new THREE.Vector3(w * .95, hh * .93, step * 1.7)); im.setMatrixAt(i, m); im.setColorAt(i, c.set(col[Math.floor(rng() * 4)]).multiplyScalar(.82 + rng() * .3)); }); g.add(im);
      const core = new THREE.Mesh(new THREE.ConeGeometry(half * 1.414 * .93, rows * hh * .97, 4).rotateY(Math.PI / 4), new THREE.MeshStandardMaterial({ color: '#3a0f06' })); core.position.y = rows * hh * .46; g.add(core); const cap = new THREE.Mesh(new THREE.ConeGeometry(step * 1.5, hh * 1.6, 4).rotateY(Math.PI / 4), new THREE.MeshStandardMaterial({ color: '#ffb84a', emissive: '#ff7a1a', emissiveIntensity: .7, metalness: .6, roughness: .3 })); cap.position.y = rows * hh + hh * .5; g.add(cap); return g; };
    if (tall) { put(brick(5, 13), 7, -14, .62, -1.3); put(brick(2.8, 8), 2.6, -21, .62, -.4); } else { put(brick(6.6, 16), 18.4, -14, .62, -1.6); put(brick(4.2, 11), 9.4, -23, .62, -1); }
    // ---- small smoking volcano up front ----
    const vz = tall ? 9 : 13, vx = tall ? 0 : -2.2, vg = new THREE.ConeGeometry(4.6, 4.6, 72, 24, true), vp = vg.attributes.position; for (let i = 0; i < vp.count; i++) { const x = vp.getX(i), y = vp.getY(i), z = vp.getZ(i), a = Math.atan2(z, x), top = Math.max(0, (y + 2.3) / 4.6), rr2 = Math.max(.62, Math.hypot(x, z)) * (1 + (fb(a * 3 + 9, y * .8 + 4) - .5) * .5); vp.setXYZ(i, Math.cos(a) * rr2, Math.min(y, 1.62 + Math.sin(a * 5) * .09), Math.sin(a) * rr2); } vg.computeVertexNormals();
    const volc = new THREE.Group(); volc.add(new THREE.Mesh(vg, new THREE.MeshStandardMaterial({ color: '#2e120c', roughness: .95, side: THREE.DoubleSide }))); const mouth = new THREE.Mesh(new THREE.CircleGeometry(.72, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffb03a', toneMapped: false })); mouth.position.y = 1.5; volc.add(mouth);
    put(volc, vx, vz, 0, 1.7); const vl = new THREE.PointLight('#ff7a20', 26, 7, 1.8); vl.position.set(vx, hgt(vx, vz) + 4.4, vz); sc.add(vl);
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x2 = cv.getContext('2d'), rgd = x2.createRadialGradient(64, 64, 0, 64, 64, 64); rgd.addColorStop(0, 'rgba(255,255,255,.55)'); rgd.addColorStop(.5, 'rgba(255,255,255,.22)'); rgd.addColorStop(1, 'rgba(255,255,255,0)'); x2.fillStyle = rgd; x2.fillRect(0, 0, 128, 128); const tx = new THREE.CanvasTexture(cv);
    for (let i = 0; i < 70; i++) { const t = i / 70, sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, fog: false, opacity: .2 * (1 - t) * (1 - t) + .012, color: C('#ff9a5a').lerp(C('#8a80a8'), Math.min(1, t * 4)) })); sp.scale.setScalar(.9 + t * 4.2 + rng() * .8); sp.position.set(vx + Math.sin(t * 8) * .5 + t * 6 + (rng() - .5) * (.3 + t * 1.6), hgt(vx, vz) + 3.6 + t * 9, vz - t * 5); sc.add(sp); }
    // ---- loose rocks ----
    const rockM = new THREE.MeshStandardMaterial({ color: '#5a2414', roughness: .95, flatShading: true }); for (let i = 0; i < 150; i++) { const x = -45 + rng() * 90, z = -26 + rng() * 48; if (pools.some(([px, pz, R]) => Math.hypot(x - px, z - pz) < R * 1.4)) continue; const q = new THREE.Mesh(new THREE.DodecahedronGeometry(.12 + rng() * rng() * .75, 0), rockM); q.scale.y = .7; put(q, x, z, rng() * 6); }
    r.render(sc, cam); return out(); },
};
window.ready = true;</script>`;
(async () => {
  const srv = http.createServer((q, s) => { const u = q.url.split('?')[0]; const f = u === '/models.js' ? path.join(__dirname, 'models.js') : u.startsWith('/three/') ? path.join(LIB, 'node_modules', u) : null; if (u === '/') { s.setHeader('content-type', 'text/html'); return s.end(HTML); } if (!f || !fs.existsSync(f)) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', f.endsWith('.json') ? 'application/json' : 'text/javascript'); s.end(fs.readFileSync(f)); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.stack)); p.on('console', m => m.type() === 'error' && console.log(m.text().slice(0, 800)));
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction('window.ready', null, { timeout: 60000 }); fs.mkdirSync(OUT, { recursive: true });
  const jobs = [['title-wide', 'scene', false], ['title-tall', 'scene', true], ['logo', 'logo'], ['space', 'space'], ...['vulkara', 'cryonis', 'xythera', 'mycelion', 'noctyra'].map(i => ['planet-' + i, 'planet', i])];
  for (const [n, f, a] of jobs) { if (ONLY && !new RegExp(ONLY).test(n)) continue; const d = await p.evaluate(([f, a]) => window.shots[f](a), [f, a]); fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from(d.split(',')[1], 'base64')); console.log(n); }
  await b.close(); srv.close();
})();
