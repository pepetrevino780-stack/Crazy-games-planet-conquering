// Renders models.js with three.js in headless Chrome: four passes per sprite
// (colour, shadow, owner mask, glow) as PNGs in <out>. Then run pack.py.
// usage: node tools/art3d/render.cjs <folder with node_modules/three> <out> [name filter]
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = (() => { try { return require('playwright'); } catch { return require('/opt/npm-tools/node_modules/playwright'); } })();
const [,, LIB, OUT, FILTER = ''] = process.argv;
const HTML = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/":"/three/"}}</script><script type="module">
import * as THREE from 'three'; import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'; import { sprites, icons, flying, aliens } from '/models.js';
const S = 640, r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(S, S); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12;
const pm = new THREE.PMREMGenerator(r), env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
const black = new THREE.MeshBasicMaterial({ color: 0 }), white = new THREE.MeshBasicMaterial({ color: 0xffffff });
window.names = { sprites: Object.keys(sprites), icons: Object.keys(icons), flying: Object.keys(flying), aliens: Object.keys(aliens) };
window.shoot = (kind, name) => {
  const o = { sprites, icons, flying, aliens }[kind][name](), sc = new THREE.Scene(); sc.environment = env; sc.environmentIntensity = 0.55; sc.add(o);
  o.traverse(m => { if (m.isMesh) { m.castShadow = !m.material.transparent; m.receiveShadow = !m.material.transparent; } });
  const key = new THREE.DirectionalLight('#fff1dc', 3.1); key.position.set(-3, 7, 5.5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); key.shadow.radius = 5; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
  const rim = new THREE.DirectionalLight('#9f7bff', 2.2); rim.position.set(4, 3, -5); const fill = new THREE.DirectionalLight('#6fd0ff', 0.7); fill.position.set(6, 2, 4); sc.add(key, rim, fill, new THREE.HemisphereLight('#cfd8ff', '#5a3a50', 0.9));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.55 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.002; floor.receiveShadow = true;
  const H = 2.05, cam = new THREE.OrthographicCamera(-H, H, H, -H, 0.1, 60);
  const box = new THREE.Box3().setFromObject(o), c = box.getCenter(new THREE.Vector3());
  if (kind === 'aliens') { cam.position.set(9, 6.5, 9); cam.lookAt(0.12, 0.92, 0.12); cam.left = cam.bottom = -1.45; cam.right = cam.top = 1.45; } else if (kind === 'sprites') { cam.position.set(9, 9.2, 9); cam.lookAt(0, 0.85, 0); } else if (kind === 'icons') { const R = box.getSize(new THREE.Vector3()).length() * 0.5; cam.position.set(c.x + 9, c.y + 6.5, c.z + 9); cam.lookAt(c); cam.left = cam.bottom = -R; cam.right = cam.top = R; } else { cam.position.set(0, 3, 10); cam.lookAt(0, 0, 0); cam.left = cam.bottom = -1.3; cam.right = cam.top = 1.3; }
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const g = new THREE.Vector3(0, 0, 0).project(cam), out = { ax: (g.x + 1) / 2, ay: (1 - g.y) / 2 };
  const snap = () => { r.render(sc, cam); return r.domElement.toDataURL('image/png'); };
  out.color = snap();
  const mats = new Map(); o.traverse(m => { if (m.isMesh) mats.set(m, m.material); });
  if (kind === 'sprites' || kind === 'aliens') { sc.add(floor); mats.forEach((mt, m) => { m.material = m.castShadow ? new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }) : new THREE.MeshBasicMaterial({ visible: false }); }); out.shadow = snap(); sc.remove(floor); }
  r.toneMapping = THREE.NoToneMapping;
  mats.forEach((mt, m) => { m.material = mt.userData.own ? white : mt.transparent ? new THREE.MeshBasicMaterial({ visible: false }) : black; }); out.mask = snap();
  mats.forEach((mt, m) => { m.material = mt.userData.glow ? new THREE.MeshBasicMaterial({ color: mt.userData.glow }) : mt.transparent ? new THREE.MeshBasicMaterial({ visible: false }) : black; }); out.glow = snap();
  r.toneMapping = THREE.ACESFilmicToneMapping; return out;
}; window.ready = true;</script>`;
(async () => {
  const srv = http.createServer((q, s) => { const u = q.url.split('?')[0]; const f = u === '/models.js' ? path.join(__dirname, 'models.js') : u.startsWith('/three/') ? path.join(LIB, 'node_modules', u) : null; if (u === '/') { s.setHeader('content-type', 'text/html'); return s.end(HTML); } if (!f || !fs.existsSync(f)) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', 'text/javascript'); s.end(fs.readFileSync(f)); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.stack)); p.on('console', m => m.type() === 'error' && console.log(m.text()));
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction('window.ready', null, { timeout: 60000 });
  fs.mkdirSync(OUT, { recursive: true }); const names = await p.evaluate('window.names'), metaFile = OUT + '/meta.json', meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile)) : {};
  for (const kind of Object.keys(names)) for (const n of names[kind]) {
    if (FILTER && !new RegExp(FILTER).test(`${kind}/${n}`)) continue;
    const o = await p.evaluate(([k, x]) => window.shoot(k, x), [kind, n]); meta[`${kind}/${n}`] = { ax: o.ax, ay: o.ay };
    for (const k of ['color', 'shadow', 'mask', 'glow']) if (o[k]) fs.writeFileSync(`${OUT}/${kind}.${n}.${k}.png`, Buffer.from(o[k].split(',')[1], 'base64'));
  }
  fs.writeFileSync(metaFile, JSON.stringify(meta)); await b.close(); srv.close(); console.log(Object.keys(meta).length, 'sprites');
})();
