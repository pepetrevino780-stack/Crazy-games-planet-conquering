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
  const m = new THREE.ShaderMaterial({ uniforms: { sea: { value: C(p.sea) }, low: { value: C(p.low) }, high: { value: C(p.high) }, glow: { value: C(p.glow) }, air: { value: C(p.air) }, lava: { value: p.lava }, seed: { value: p.seed }, sun: { value: sun.clone().normalize() } },
    vertexShader: 'varying vec3 o;varying vec3 w;varying vec3 v;void main(){o=normalize(position);w=normalize(mat3(modelMatrix)*normal);vec4 q=modelMatrix*vec4(position,1.);v=normalize(cameraPosition-q.xyz);gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: NOISE + \`uniform vec3 sea,low,high,glow,air,sun;uniform float lava,seed;varying vec3 o,w,v;void main(){
      vec3 p=o*2.1+seed;float warp=f(p*1.3);float e=f(p+warp*1.4);float d=f(p*5.+warp);float land=smoothstep(.49,.53,e);
      vec3 c=mix(sea*(.7+.6*d),mix(low,high,smoothstep(.52,.72,e+d*.12)),land);
      float hh=f(p+warp*1.4+sun*.03);float bump=clamp((e-hh)*14.*land,-.5,.5);
      float cr=1.-abs(f(p*2.6+3.)-.5)*2.;float vein=smoothstep(.955,.995,cr)*lava;
      vec3 N=normalize(w);float l=dot(N,sun);float day=smoothstep(-.12,.55,l);float cl=smoothstep(.55,.75,f(p*1.7+vec3(e*2.,9.,0.)))*.55*(1.-lava*.5);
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
  async scene(tall) {
    const W = tall ? 1000 : 1920, H = tall ? 1700 : 1080; r.setSize(W, H); const sc = new THREE.Scene(), sun = new THREE.Vector3(.55, .5, .55);
    const s = sky('#140a2c', '#6a2a8a', '#1a5a80'); s.userData.sky.uniforms.asp.value = W / H; sc.add(s); lights(sc, sun);
    sc.fog = new THREE.Fog('#3a1a5a', 26, 95);
    const cam = new THREE.PerspectiveCamera(tall ? 46 : 34, W / H, .1, 400); cam.position.set(0, 4.6, 20); cam.lookAt(0, tall ? -1.4 : 5.2, 0); 
    const big = planet('vulkara', 17, new THREE.Vector3(.8, .55, .45)); big.position.set(tall ? 9 : 15, tall ? 9 : 21, -80); big.rotation.set(.3, 2.2, .1); sc.add(big);
    const moon = planet('cryonis', 3.1, new THREE.Vector3(.8, .55, .45)); moon.position.set(tall ? -13 : -30, tall ? 14 : 27, -80); sc.add(moon);
    // Ground: soft alien hills
    const hgt = (x, z) => Math.sin(x * .21 + 1.3) * .5 + Math.sin(z * .27 + x * .09) * .55 + Math.sin(x * .63 + z * .41) * .16 + Math.max(0, -z - 10) * .085 + (z > 6 ? (z - 6) * -.06 : 0);
    const gg = new THREE.PlaneGeometry(150, 90, 300, 180); gg.rotateX(-Math.PI / 2); gg.translate(0, 0, -22); const gp = gg.attributes.position, col = [], c1 = C('#5a2a6a'), c2 = C('#8a4a6a'), c3 = C('#2f7a6a'), t = new THREE.Color(); for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = gp.getZ(i), y = hgt(x, z); gp.setY(i, y); t.copy(c1).lerp(c2, .5 + .5 * Math.sin(x * .7 + z * .5)).lerp(c3, Math.max(0, Math.sin(x * .33 - z * .29)) * .6); col.push(t.r, t.g, t.b); } gg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); gg.computeVertexNormals();
    const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 })); ground.receiveShadow = true; sc.add(ground);
    const put = (o, x, z, k = 1, ry = 0, y = null) => { o.traverse(m => { if (m.isMesh) { m.castShadow = !m.material.transparent; m.receiveShadow = !m.material.transparent; } }); const g = new THREE.Group(); g.add(o); g.scale.setScalar(k); g.rotation.y = ry; g.position.set(x, y ?? hgt(x, z) - .05, z); sc.add(g); return g; };
    const has = n => sprites[n]; const cx = tall ? 0 : 3.5;
    const R = -.35;
    if (has('capital_vulkara')) put(sprites.capital_vulkara(), cx + (tall ? .4 : 1.2), -7, 2.2, R);
    for (const [n, x, z, k] of [['spire_3', 5.6, -8, 1.5], ['habitat_3', -4.6, -8.5, 1.25], ['starport_3', tall ? 3 : 9.6, -12, 1.5], ['dome_3', -7.4, -12, 1.2], ['mountain_vulkara', 12.5, -20, 2.6], ['mountain_xythera', -13, -22, 3], ['mountain_vulkara', -3, -27, 3.2], ['mountain_mycelion', 21, -26, 3.4], ['mountain_vulkara', -24, -24, 3.2], ['mountain_xythera', 5, -32, 3.4], ['turret', 8.6, -3.2, 1.1], ['turret', -7.6, -3.6, 1.1], ['crystal', -3.4, 3.8, .75], ['crystal', 8.8, 2.2, .9], ['walker_1', -5.2, -2.6, 1.15]]) if (has(n)) put(sprites[n](), cx + x, z, k, R + (rng() - .5) * .5);
    for (let i = 0; i < 26; i++) { const n = ['tree_xythera', 'tree_mycelion', 'crystal'][i % 3], x = -30 + rng() * 64, z = -20 + rng() * 14; if (has(n) && Math.abs(x - cx) > 7) put(sprites[n](), x, z, .8 + rng() * .8, rng() * 6); }
    // The alien line-up, facing us
    const crew = tall ? [['a', 'gorath_2', -2.75, 5.2, 1.5], ['a', 'draxid_2', 2.75, 5.0, 1.55], ['a', 'oculon_2', 0, 6.4, 1.55], ['a', 'vexari_1', -1.45, 3.6, 1.45], ['a', 'lumen_1', 1.5, 3.4, 1.45]]
      : [['a', 'oculon_2', 0, 4.2, 1.4], ['a', 'gorath_2', -2.4, 3.2, 1.35], ['a', 'draxid_2', 2.3, 3.2, 1.4], ['a', 'vexari_1', -1.35, 1.2, 1.35], ['a', 'lumen_1', 1.4, 1, 1.35], ['a', 'kryll_2', 4.3, 2, 1.3], ['a', 'terran_1', -4.1, 1.4, 1.35]];
    for (const [, n, x, z, k] of crew) if (aliens[n]) put(aliens[n](), cx + x, z, k, -Math.PI / 4 + Math.PI / 4 * 0 - x * .05);
    if (has('mothership')) put(sprites.mothership(), cx + (tall ? -1.6 : -3), -14, tall ? 2.3 : 3.8, .5, tall ? 8.2 : 9.2);
    if (has('saucer')) for (const [x, y, z, k] of tall ? [[4.6, 9.6, -14, 1], [-5.4, 6.4, -9, .8], [4.4, 6.6, -6, .7]] : [[4.8, 9.4, -9, 1.2], [8.6, 7.6, -14, 1.2], [-11, 9.6, -13, 1.3], [-14.5, 7, -7, 1.1]]) put(sprites.saucer(), cx + x, z, k, .4, y);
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
