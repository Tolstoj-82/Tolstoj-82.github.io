const english = {
 'Farbe':'Color',
 'Dreiecksnetz':'Mesh','JSON-Dateien hier ablegen':'Drop JSON files here',
 'Nicht importiert':'Not imported','Nur JSON-Dateien':'JSON files only','Importierte Formen':'Shapes imported',
 'STL exportieren':'Export STL','Gespeicherte Formen':'Saved shapes','Form lokal speichern':'Save locally','JSON importieren':'Import JSON',
 'Unterseite':'Bottom','Oberseite':'Top','Körper':'Body','Länge':'Length','Breite':'Width','Höhe':'Height','Auflösung':'Resolution','Eckenradius':'Corner radius','Kantenradius unten':'Bottom edge radius','Kantenradius oben':'Top edge radius','Seitenwölbung':'Side bulge','Übergangsrundung':'Blend radius',
 '3D-Ansicht':'3D view','Ansicht zurücksetzen':'Reset view','Oben':'Top','Unten':'Bottom','Vorne':'Front','Rechts':'Right','Hinten':'Back','Links':'Left',
 'Ziehen zum Drehen, Mausrad zum Zoomen, Umschalt + Ziehen zum Verschieben':'Drag to rotate, scroll to zoom, Shift + drag to pan',
 '2D-Ansichten':'2D views','Ansicht von oben':'Top view','Vorderansicht':'Front view','Seitenansicht':'Side view','Unteransicht':'Bottom view',
 'Nur bei Eckenradius 0 mm':'Set the corner radius to 0 mm to enable this',
 'Bitte positive Maße eingeben.':'Enter positive dimensions.','Die Höhe muss positiv sein.':'Height must be positive.',
 'Abbrechen':'Cancel','Dateiname für die STL-Datei:':'STL filename','Exportieren':'Export','meine-form':'my-shape',
 'Form auswählen …':'Select a shape…','Keine gespeicherten Formen':'No saved shapes',' als JSON herunterladen':' as JSON','Diese Form als JSON exportieren':'Export this shape as JSON','Diese Form löschen':'Delete this shape',' löschen':' delete',
 'Speicherfehler':'Storage error','Lokales Speichern ist in diesem Browser nicht verfügbar.':'Local storage is unavailable in this browser.',
 'Form speichern':'Save shape','Name der Form:':'Shape name','Speichern':'Save','Form überschreiben':'Replace shape','Vorhandene Form überschreiben?':'Replace the existing shape?','Überschreiben':'Replace',
 'Form löschen':'Delete shape','Löschen':'Delete','JSON exportieren':'Export JSON','Keine gültigen Formen gefunden.':'No valid shapes found.',
 'Ungültige Form: ':'Invalid shape: ','Ungültige Maße: ':'Invalid dimensions: ','Ungültiger Wert: ':'Invalid value: ','Import fehlgeschlagen':'Import failed','Ungültige JSON-Datei.':'Invalid JSON file.',
 'Dreiecke':'triangles'
};
function tr(text){
  return document.documentElement.lang==='en' ? english[text]??text : text;
}
function showCount(){
  $('status').textContent=mesh.length.toLocaleString('en-GB').replaceAll(',', document.documentElement.lang === 'de' ? "'" : ',')+' '+tr('Dreiecke');
}
function updateTips(lang) {
  const tip = (id,de,en) => $(id).dataset.tooltip = lang === 'de' ? de : en;
  tip('export','Modell in voller Auflösung herunterladen','Download the full-resolution model');
  tip('store','Form in diesem Browser speichern','Save this shape in this browser');
  tip('importJson','Eine oder mehrere JSON-Dateien importieren','Import one or more JSON files');
  tip('presetLabel','Gespeicherte Formen verwalten','Manage saved shapes');
  tip('shape-color','Farbe der Vorschau ändern','Change the preview color');
  tip('color-label','Farbe der Vorschau ändern','Change the preview color');
  tip('mesh-view','Dreieckskanten ein- oder ausblenden','Show or hide triangle edges');
  tip('bounds-view','Begrenzungsbox ein- oder ausblenden','Show or hide bounding box');
  $('bounds-view').setAttribute('aria-label',lang==='de'?'Begrenzungsbox':'Bounding box');
  tip('toggle2d','2D-Ansichten ein- oder ausblenden','Show or hide 2D views');
  tip('n','Höhere Werte erzeugen ein feineres Netz (8 bis 64)','Higher values produce a finer mesh (8 to 64)');
  for(const button of document.querySelectorAll('[data-view]')){
    button.dataset.tooltip = button.dataset.view === 'iso'
      ? (lang==='de'?'Drehung, Zoom und Position zurücksetzen':'Reset rotation, zoom and position')
      : (lang==='de'?'Ansicht wechseln':'Switch view')+' ('+button.textContent+')';
  }
  for(const [id,label,,max] of defs){
    if(!max)continue;
    const description = {
      r:['Ecken der Grundform abrunden','Round the corners in plan view'],
      f:['Kante zwischen Wand und Fläche abrunden','Round the edge between the wall and the face'],
      bow:['Seiten nach außen wölben','Bow the sides outward'],
      blend:['Übergänge im Umriss glätten','Smooth transitions along the outline']
    }[id.slice(0,-1)];
    for(const input of [id,'s'+id])tip(input,...description);
  }
}
function setupLanguage(){
  const labels=[];
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
    const node=walker.currentNode, original=node.data.trim();
    if(!original || node.parentElement.closest('#presetMenu, #language'))continue;
    const label=original.replace(/ \(mm\)$/,'');
    if(Object.hasOwn(english,label))labels.push(()=>node.data=tr(label)+original.slice(label.length));
  }
  function change(lang){
    document.documentElement.lang=lang;

    $('language').setAttribute('aria-label',lang==='en'?'Language':'Sprache');
    for(const button of $('language').querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.lang===lang));
    labels.forEach(update=>update());
    $('importJson').removeAttribute('title');
    updateTips(lang);
    $('importJson').setAttribute('aria-label',tr('JSON importieren'));
    $('export').setAttribute('aria-label',tr('STL exportieren'));
    for(const [id,label,,max] of defs)if(max)$('s'+id).setAttribute('aria-label',tr(label)+' in mm');
    lockBow(0);lockBow(1);
    refresh($('presets').value);
    if(mesh.length)showCount();else build();
    try{localStorage.setItem('clay-lang',lang)}catch{}
  }
  let lang='de';
  try{if((localStorage.getItem("tolstoj.language") || localStorage.getItem('clay-lang'))==='en')lang='en'}catch{}
  $('language').onclick=e=>{if(e.target.dataset.language){change(e.target.dataset.language);try{localStorage.setItem('tolstoj.language',e.target.dataset.language)}catch{}}};
  change(lang);
}
const $ = id => document.getElementById(id),
  fields = $('fields');
const defs = [['a', 'Länge', 100], ['b', 'Breite', 60], ['r0', 'Eckenradius', 8, 50], ['f0', 'Kantenradius unten', 2, 20], ['bow0', 'Seitenwölbung', 0, 50], ['blend0', 'Übergangsrundung', 0, 50], ['c', 'Länge', 85], ['d', 'Breite', 45], ['r1', 'Eckenradius', 8, 50], ['f1', 'Kantenradius oben', 2, 20], ['bow1', 'Seitenwölbung', 0, 50], ['blend1', 'Übergangsrundung', 0, 50], ['h', 'Höhe', 20], ['n', 'Auflösung', 24]];
for (const [id, label, v, max] of defs) {
  if (id === 'a' || id === 'c') fields.insertAdjacentHTML('beforeend', `<h2>${id === 'a' ? 'Unterseite' : 'Oberseite'}</h2>`);
  if (max) {
    fields.insertAdjacentHTML('beforeend', `<div class="range" id="row${id}"><label for="${id}">${label}</label><input aria-label="${label} in mm" type="range" id="s${id}" min="0" max="${max}" step="0.1" value="${v}"><input type="number" id="${id}" min="0" step="0.1" value="${v}"></div>`);
  } else {
    if (id === 'h') fields.insertAdjacentHTML('beforeend', '<h2>Körper</h2>');
    fields.insertAdjacentHTML('beforeend', `<label id="row${id}">${label}${id === 'n' ? '' : ' (mm)'}<input type="number" id="${id}" min="${id === 'n' ? 8 : 0.1}" step="${id === 'n' ? 1 : 0.1}" value="${v}"></label>`);
  }
}
const cv = $('cv'),
  ctx = cv.getContext('2d');
let mesh = [],
  span = 100,
  height = 20,
  yaw = -.65,
  pitch = .65,
  zoom = 1,
  panX = 0,
  panY = 0;
const sub = (a, b) => a.map((v, i) => v - b[i]),
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = a => {
    let l = Math.hypot(...a);
    return a.map(v => v / (l || 1));
  };
function values() {
  return Object.fromEntries(defs.map(([id]) => [id, Number($(id).value)]));
}
function limits(id, max) {
  let el = $(id),
    s = $('s' + id);
  max = Math.max(0, Math.floor(max * 10) / 10);
  s.max = el.max = max;
  let v = Math.min(max, Math.max(0, Number(el.value) || 0));
  el.value = s.value = v;
  return v;
}
function lockBow(i) {
  const locked = Number($('r' + i).value) !== 0;
  for (const prefix of ['bow', 'sbow']) {
    const input = $(prefix + i);
    input.disabled = locked;
    if (locked) input.value = 0;
  }
  $('rowbow' + i).dataset.tooltip = locked ? tr('Nur bei Eckenradius 0 mm') : '';
}
function normalize(p) {
  for (const i of [0, 1]) if (p['r' + i] > 0) p['bow' + i] = 0;
  return p;
}
function build() {
  try {
    let p = values();
    for (let i = 0; i < 2; i++) {
      let a = i ? 'c' : 'a',
        b = i ? 'd' : 'b';
      if (!(p[a] > 0 && p[b] > 0)) throw Error(tr('Bitte positive Maße eingeben.'));
      let m = Math.min(p[a], p[b]) / 2;
      p['r' + i] = limits('r' + i, m);
      lockBow(i);
      p['bow' + i] = limits('bow' + i, p['r' + i] ? 0 : m);
      p['blend' + i] = limits('blend' + i, m);
    }
    if (!(p.h > 0)) throw Error(tr('Die Höhe muss positiv sein.'));
    p.f0 = limits('f0', Math.min(p.h * .49, Math.min(p.a, p.b) * .49));
    p.f1 = limits('f1', Math.min(p.h * .49, Math.min(p.c, p.d) * .49));
    let n = Math.max(8, Math.min(64, Math.round(p.n) || 24)),
      N = n * 8;
    $('n').value = n;
    height = p.h;
    // Sample each convex outline by polar angle. Rounded rectangles with bowed straight sections are first constructed as dense boundary polygons.
    function outline(w, d, r, bow, blend) {
      let x = w / 2,
        y = d / 2;
      let poly = [];
      for (let q = 0; q < 4; q++) {
        let t = q * Math.PI / 2,
          cx = (q === 0 || q === 3 ? 1 : -1) * (x - r),
          cy = (q < 2 ? 1 : -1) * (y - r);
        for (let j = 0; j <= n; j++) {
          let a = t + j / n * Math.PI / 2;
          poly.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
        }
        let next = (q + 1) % 4,
          nx = (next === 0 || next === 3 ? 1 : -1) * (x - r),
          ny = (next < 2 ? 1 : -1) * (y - r),
          a = t + Math.PI / 2;
        let A = [cx + r * Math.cos(a), cy + r * Math.sin(a)],
          B = [nx + r * Math.cos(a), ny + r * Math.sin(a)];
        for (let j = 1; j < n; j++) {
          let u = j / n,
            b = bow * 4 * u * (1 - u);
          poly.push([A[0] * (1 - u) + B[0] * u + b * Math.cos(a), A[1] * (1 - u) + B[1] * u + b * Math.sin(a)]);
        }
      }
      if (blend > 0) {
        let clean = poly.filter((v, i) => Math.hypot(v[0] - poly[(i + poly.length - 1) % poly.length][0], v[1] - poly[(i + poly.length - 1) % poly.length][1]) > 1e-8);
        if (clean.length > 2) {
          let lens = clean.map((v, i) => Math.hypot(v[0] - clean[(i + 1) % clean.length][0], v[1] - clean[(i + 1) % clean.length][1])),
            per = lens.reduce((a, b) => a + b, 0),
            samples = [],
            j = 0,
            start = 0;
          for (let i = 0; i < N * 2; i++) {
            let t = i * per / (N * 2);
            while (j < lens.length - 1 && start + lens[j] < t) {
              start += lens[j++];
            }
            let u = (t - start) / lens[j],
              a = clean[j],
              b = clean[(j + 1) % clean.length];
            samples.push(a.map((v, k) => v * (1 - u) + b[k] * u));
          }
          let radius = Math.min(Math.floor(N / 4), Math.max(1, Math.round(blend / per * N * 2)));
          poly = samples.map((v, i) => {
            let sum = [0, 0],
              weight = 0;
            for (let k = -radius; k <= radius; k++) {
              let a = samples[(i + k + samples.length) % samples.length],
                w = radius + 1 - Math.abs(k);
              sum[0] += a[0] * w;
              sum[1] += a[1] * w;
              weight += w;
            }
            return sum.map(x => x / weight);
          });
        }
      }
      // For each segment only intersect rays in its angular interval.
      // Keep the outermost crossing for strongly bowed profiles.
      const distances = new Float64Array(N);
      const angleIndex = ([x,y]) => Math.atan2(y,x) * N / (2*Math.PI);
      let start = angleIndex(poly[0]);
      for (let j=0; j<poly.length; j++) {
        const [x,y] = poly[j], next = poly[(j+1)%poly.length];
        const ex = next[0]-x, ey = next[1]-y;
        const end = angleIndex(next);
        let delta = end-start;
        if (delta < -N/2) delta += N;
        if (delta > N/2) delta -= N;
        const first = Math.ceil(start + Math.min(0,delta) - 1e-9);
        const last = Math.floor(start + Math.max(0,delta) + 1e-9);
        for (let k=first; k<=last; k++) {
          const i = (k+N)%N;
          const [dx,dy] = rays[i];
          const den = dx*ey - dy*ex;
          if (Math.abs(den)<1e-10) continue;
          distances[i] = Math.max(distances[i], (x*ey-y*ex)/den);
        }
        start = end;
      }
      return rays.map(([dx,dy],i)=>[distances[i]*dx, distances[i]*dy]);
    }
    // Sample each quarter from axis to axis. The middle ray goes through
    // the box corner, so even a zero-radius corner is represented exactly.
    function roundedBox(x, y, radius, z) {
      const cx = x - radius, cy = y - radius;
      const points = new Array(N);
      for (let j = 0; j <= 2*n; j++) {
        let u = j <= n ? x : x * (2*n-j)/n;
        let v = j <= n ? y*j/n : y;
        if (radius > 0 && u > cx && v > cy) {
          // Intersect the ray with the quarter circle about (cx, cy).
          const length2 = u*u + v*v;
          const cross = u*cy - v*cx;
          const root = Math.sqrt(Math.max(0, radius*radius*length2 - cross*cross));
          const scale = (u*cx + v*cy + root)/length2;
          u *= scale;
          v *= scale;
        }
        points[j] = [u, v, z];
        if (j < 2*n) points[4*n-j] = [-u, v, z];
        if (j > 0) points[4*n+j] = [-u, -v, z];
        if (j > 0 && j < 2*n) points[N-j] = [u, -v, z];
      }
      return points;
    }
    const rings = [];
    const custom = p.bow0 || p.bow1 || p.blend0 || p.blend1;
    const rays = custom && Array.from({length:N}, (_,i)=>{
      const angle = 2*Math.PI*i/N;
      return [Math.cos(angle), Math.sin(angle)];
    });
    function ring(z, inset) {
      const t = z / p.h;
      const mix = (bottom, top) => bottom*(1-t) + top*t;
      // Offset each side along its normal. A radial contraction would pull
      // the midpoint of a straight edge farther inward than its ends.
      const x = mix(p.a, p.c)/2 - inset;
      const y = mix(p.b, p.d)/2 - inset;
      const radius = Math.max(0, mix(p.r0, p.r1) - inset);
      if (!custom) {
        rings.push(roundedBox(x, y, radius, z));
        return;
      }
      const bow = mix(p.bow0, p.bow1);
      const blend = mix(p.blend0, p.blend1);
      const profile = outline(2*x, 2*y, radius, bow, blend);
      rings.push(profile.map(([u,v]) => [u, v, z]));
    }
    if (p.f0) {
      for (let j = 0; j <= n; j++) {
        let t = j / n * Math.PI / 2;
        ring(p.f0 * (1 - Math.cos(t)), p.f0 * (1 - Math.sin(t)));
      }
    } else ring(0, 0);
    if (p.f1) {
      for (let j = 0; j <= n; j++) {
        let t = j / n * Math.PI / 2;
        ring(p.h - p.f1 + p.f1 * Math.sin(t), p.f1 * (1 - Math.cos(t)));
      }
    } else ring(p.h, 0);
    const m = mesh = triangulate(rings);
    preparePreview(rings, p.f0 ? n : 0);
    span = Math.max(p.a + 2 * p.bow0, p.b + 2 * p.bow0, p.c + 2 * p.bow1, p.d + 2 * p.bow1, p.h);
    showCount();
    $('store').disabled = $('export').disabled = false;
    draw();
  } catch (e) {
    mesh = [];
    preparePreview([]);
    $('status').textContent = e.message;
    $('store').disabled = $('export').disabled = true;
    draw();
  }
}
// Camera orientation is a proper orthonormal rotation, updated in screen space.
function mul(A, B) {
  return A.map(row => B[0].map((_, j) => row.reduce((sum, v, k) => sum + v * B[k][j], 0)));
}
function rx(a) {
  let c = Math.cos(a),
    s = Math.sin(a);
  return [[1, 0, 0], [0, c, -s], [0, s, c]];
}
function rz(a) {
  let c = Math.cos(a),
    s = Math.sin(a);
  return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
}
function camera(a, b) {
  return mul(rx(b + Math.PI / 2), rz(a));
}
let orientation = camera(yaw, pitch);
let vertices = [],
  faces = [],
  sections = [],
  frame,
  allViews = false;
function triangulate(rings) {
  const count = rings[0].length, triangles = [];
  const bottom = [0,0,0], top = [0,0,height];
  for (let i=0; i<count; i++) {
    const k = (i+1)%count;
    for (let j=1; j<rings.length; j++) {
      const lo = rings[j-1], hi = rings[j];
      triangles.push([lo[i],lo[k],hi[k]], [lo[i],hi[k],hi[i]]);
    }
    triangles.push([bottom,rings[0][k],rings[0][i]], [top,rings.at(-1)[i],rings.at(-1)[k]]);
  }
  return triangles;
}

// Sample each rounded edge independently to preserve both ends of the side wall.
let moving, motionTimer;
let wallStart;
function preparePreview(rings, lowerEnd) {
  wallStart = lowerEnd;
  sections = rings;
  ({vertices,faces} = projectable(mesh));
  boxCorners = makeBox(vertices);
  moving = null;
  if (mesh.length <= 1280) return;
  const sparse = rings.map((ring,j) => {
    const start = j <= lowerEnd ? 0 : lowerEnd + 1;
    const end = j <= lowerEnd ? lowerEnd : rings.length - 1;
    if (j !== end && (j-start) % Math.max(1,Math.ceil((end-start)/4))) return null;
    return Array.from({length:64},(_,i)=>ring[Math.round(i*ring.length/64)]);
  }).filter(Boolean);
  moving = projectable(triangulate(sparse));
}
function projectable(triangles) {
  const cache = new Map();
  function vertex(p) {
    if (!cache.has(p)) cache.set(p, {
      xyz: [p[0], p[1], p[2] - height / 2],
      x: 0,
      y: 0,
      z: 0
    });
    return cache.get(p);
  }
  const faces = triangles.map(([a, b, c]) => ({
    a: vertex(a),
    b: vertex(b),
    c: vertex(c),
    normal: unit(cross(sub(b, a), sub(c, a))),
    depth: 0
  }));
  return {faces, vertices:Array.from(cache.values())};
}
function surface(c,fast=false) {
  const w = c.clientWidth,
    h = c.clientHeight,
    D = fast ? 1 : devicePixelRatio || 1;
  if (!w || !h) return;
  const W = Math.round(w * D),
    H = Math.round(h * D);
  if (c.width !== W || c.height !== H) {
    c.width = W;
    c.height = H;
  }
  const g = c.getContext('2d');
  g.setTransform(D, 0, 0, D, 0, 0);
  g.clearRect(0, 0, w, h);
  return {
    w,
    h,
    g
  };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const colorInput = $('shape-color');
try { colorInput.value = localStorage.getItem('clay-color') || colorInput.value; } catch {}
colorInput.oninput = draw;
colorInput.onchange = () => {
  try { localStorage.setItem('clay-color',colorInput.value); } catch {}
};

// Project positive world axes with the same rotation as the mesh.
function drawAxes([right, down, depth]) {
  const g = $('axes').getContext('2d');
  g.setTransform(2,0,0,2,100,100);
  g.clearRect(-50,-50,100,100);
  g.lineCap='round';
  g.textAlign='center';
  g.textBaseline='middle';
  g.font='bold 13px system-ui';
  const labels=[];
  for(const i of [0,1,2].sort((a,b)=>depth[b]-depth[a])){
    const color=['#c63548','#11805b','#215eaf'][i];
    const angle=Math.atan2(down[i],right[i]);
    const length=32*Math.hypot(right[i],down[i]);
    g.save();
    g.rotate(angle);
    g.fillStyle=g.strokeStyle=color;
    g.lineWidth=2.5;
    g.beginPath();
    g.moveTo(0,0);
    g.lineTo(Math.max(0,length-5),0);
    g.stroke();
    g.beginPath();
    if(length<8)g.arc(length,0,3,0,2*Math.PI);
    else{
      g.moveTo(length,0);
      g.lineTo(length-8,4);
      g.lineTo(length-8,-4);
    }
    g.fill();
    g.restore();
    let x=(length+9)*Math.cos(angle),y=(length+9)*Math.sin(angle);
    for(const label of labels){
      if(Math.hypot(x-label.x,y-label.y)<15){
        x-=15*Math.sin(angle);
        y+=15*Math.cos(angle);
      }
    }
    labels.push({x,y,color,text:'XYZ'[i]});
  }
  for(const {x,y,color,text} of labels){
    g.strokeStyle='white';g.lineWidth=3;g.strokeText(text,x,y);
    g.fillStyle=color;g.fillText(text,x,y);
  }
}

let boxCorners = [];
let showBounds = false;
$('bounds-view').onclick = () => {
  showBounds = !showBounds;
  $('bounds-view').setAttribute('aria-pressed',String(showBounds));
  requestView();
};
// Build the guide from the full mesh once, so changing preview detail
// never changes the box. Each bit selects one axis's upper extent.
function makeBox(points) {
  if (!points.length) return [];
  const low = [Infinity,Infinity,Infinity], high = [-Infinity,-Infinity,-Infinity];
  for (const {xyz} of points) {
    for (let i=0; i<3; i++) {
      low[i] = Math.min(low[i],xyz[i]);
      high[i] = Math.max(high[i],xyz[i]);
    }
  }
  const padding = Math.max(...high.map((v,i)=>v-low[i])) * .05;
  return Array.from({length:8}, (_,bits)=>({
    xyz:low.map((v,i)=>bits & (1<<i) ? high[i]+padding : v-padding)
  }));
}

// Pick a complementary hue and maximize contrast against both the model
// and the white viewport. The dashed rear edges use the same hue.
function updateBoxColor() {
  const rgb = colorInput.value.slice(1).match(/../g).map(v=>parseInt(v,16)/255);
  const high = Math.max(...rgb), low = Math.min(...rgb), delta = high-low;
  const [r,g,b] = rgb;
  const hue = !delta ? 210 : (180 + 60 * (high===r ? (g-b)/delta :
    high===g ? 2+(b-r)/delta : 4+(r-g)/delta) + 360) % 360;
  const luminance = channels => dot(channels.map(v=>v<=.04045 ? v/12.92 :
    ((v+.055)/1.055)**2.4), [.2126,.7152,.0722]);
  const model = luminance(rgb)+.05;
  let best = 0, color;
  for (let light=12; light<=65; light++) {
    const l=light/100, a=.78*Math.min(l,1-l);
    const channels=[0,8,4].map(n=>{
      const k=(n+hue/30)%12;
      return l-a*Math.max(-1,Math.min(k-3,9-k,1));
    });
    const guide=luminance(channels)+.05;
    const score=Math.min(1.05/guide,Math.max(model/guide,guide/model));
    if(score>best){best=score;color='hsl('+hue+' 78% '+light+'%)';}
  }
  cv.parentElement.style.setProperty('--box-color',color);
}
updateBoxColor();
colorInput.addEventListener('input',updateBoxColor);

function drawBox(project,depth) {
  let front='', back='';
  if ((showBounds || rotating) && boxCorners.length) {
    boxCorners.forEach(project);
    const eye = depth.map(v=>-3*span*v);
    boxCorners.forEach((a,bits)=>{
      for (let axis=0; axis<3; axis++) {
        const mask = 1<<axis;
        if (bits & mask) continue;
        const b = boxCorners[bits | mask];
        const edge = 'M'+a.x+' '+a.y+'L'+b.x+' '+b.y;
        const facing = eye.some((v,i)=>i!==axis &&
          (bits & (1<<i) ? v>a.xyz[i] : v<a.xyz[i]));
        if (facing) front+=edge;
        else back+=edge;
      }
    });
  }
  $('box-front').setAttribute('d',front);
  $('box-back').setAttribute('d',back);
}

let meshView = false;
$('mesh-view').onclick = () => {
  meshView = !meshView;
  $('mesh-view').setAttribute('aria-pressed', String(meshView));
  requestView();
};
function renderModel() {
  const interacting = !!(drag || motionTimer);
  const edges = meshView && !interacting;
  const quick = interacting && moving;
  drawAxes(orientation);
  const rgb = colorInput.value.slice(1).match(/../g).map(v=>parseInt(v,16));
  const wire = dot(rgb,[.299,.587,.114])<95 ? '#ffffffaa' : '#092c43bd';
  const shades = Array.from({length:101},(_,i)=>{
    const factor=.6+i*.005;
    return 'rgb('+rgb.map(v=>Math.min(255,Math.round(v*factor))).join(',')+')';
  });
  const view = surface(cv, !!quick);
  if (!view) return;
  const {
      w,
      h,
      g
    } = view,
    s = Math.min(w, h) * .68 / span * zoom;
  const [right, down, depth] = orientation;
  function project(p) {
    p.z = dot(depth, p.xyz);
    const factor = s * 3 * span / (3 * span + p.z);
    p.x = w / 2 + panX + dot(right, p.xyz) * factor;
    p.y = h / 2 + panY + dot(down, p.xyz) * factor;
  }
  for (const p of quick ? quick.vertices : vertices) project(p);
  drawBox(project, depth);
  const visible = (quick ? quick.faces : faces).filter(f => {
    const {
      a,
      b,
      c
    } = f;
    f.depth = a.z + b.z + c.z;
    return (b.x - a.x) * (c.y - a.y) < (b.y - a.y) * (c.x - a.x);
  });
  visible.sort((a, b) => b.depth - a.depth);
  g.lineWidth = edges ? .75 : .65;
  for (const {
    a,
    b,
    c,
    normal: n
  } of visible) {
    const l = Math.max(0, -dot(depth, n) * .7 - dot(right, n) * .35 - dot(down, n) * .4);
    g.fillStyle = shades[Math.min(100,Math.round(100*l))];
    g.strokeStyle = edges ? wire : g.fillStyle;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.lineTo(c.x, c.y);
    g.closePath();
    g.fill();
    g.stroke();
  }
}
// Parallel projections only need the outlines of the horizontal sections.
function draw2D(id, view) {
  const size = surface($(id));
  if (!size || !sections.length) return;
  const {
      w,
      h,
      g
    } = size,
    scale = Math.max(1, Math.min(w - 20, h - 14)) / span;
  g.translate(w / 2, h / 2);
  g.scale(scale, scale);
  g.fillStyle = colorInput.value;
  g.beginPath();
  if (view === 'top' || view === 'bottom') {
    const sign = view === 'top' ? -1 : 1;
    for (const points of sections) {
      g.moveTo(points[0][0], sign * points[0][1]);
      for (const p of points) g.lineTo(p[0], sign * p[1]);
      g.closePath();
    }
  } else {
    const axis = view === 'front' ? 0 : 1;
    const edges = sections.map(points => {
      let max = 0;
      for (const p of points) max = Math.max(max, p[axis]);
      return [max, height / 2 - points[0][2]];
    });
    for (const [x, y] of edges) g.lineTo(x, y);
    for (const [x, y] of edges.reverse()) g.lineTo(-x, y);
    g.closePath();
  }
  g.fill();
  if (view === 'top' || view === 'bottom') {
    // Use the wall edges before the edge fillets. Only draw the near edge
    // where the opposite footprint extends beyond it, including partial tapers.
    const top = view === 'top';
    const near = sections[wallStart + Number(top)];
    const far = sections[wallStart + Number(!top)];
    const sign = top ? -1 : 1;
    function trace(points) {
      g.beginPath();
      g.moveTo(points[0][0], sign * points[0][1]);
      for (const [x,y] of points) g.lineTo(x, sign*y);
      g.closePath();
    }
    g.save();
    trace(far);
    g.clip();
    trace(near);
    // Exclude the face itself so coincident outlines stay invisible.
    g.rect(-2*span,-2*span,4*span,4*span);
    g.clip('evenodd');
    trace(near);
    const rgb = colorInput.value.match(/[a-f0-9]{2}/gi).map(v=>parseInt(v,16));
    g.strokeStyle = 'rgb(' + rgb.map(channel => Math.round(channel * .8)).join(',') + ')';
    g.lineWidth = 1.15/scale;
    g.lineJoin = 'round';
    g.stroke();
    g.restore();
  }
}
function requestView() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    renderModel();
    if (allViews && !$('orthos2d').inert) {
      draw2D('top2', 'top');
      draw2D('front2', 'front');
      draw2D('side2', 'side');
      draw2D('bottom2', 'bottom');
    }
    allViews = false;
  });
}
function draw() {
  allViews = true;
  requestView();
}
let drag = null, rotating = false;
cv.onpointerdown = e => {
  drag = [e.clientX, e.clientY];
  cv.setPointerCapture(e.pointerId);
};
cv.onpointermove = e => {
  if (!drag) return;
  let dx = e.clientX - drag[0],
    dy = e.clientY - drag[1];
  rotating = !e.shiftKey && e.buttons !== 2;
  if (!rotating) {
    panX += dx;
    panY += dy;
  } else {
    document.querySelector('#views [aria-pressed=true]')?.setAttribute('aria-pressed','false');
    yaw += dx * .009;
    pitch += dy * .009;
    orientation = camera(yaw, pitch);
  }
  drag = [e.clientX, e.clientY];
  requestView();
};
function settle(){
  clearTimeout(motionTimer);
  motionTimer = setTimeout(()=>{ motionTimer = null; requestView(); },110);
}
cv.onlostpointercapture = cv.onpointerup = cv.onpointercancel = () => {
  drag = null;
  rotating = false;
  settle();
};
cv.oncontextmenu = e => e.preventDefault();
cv.addEventListener('wheel', e => {
  e.preventDefault();
  settle();
  zoom = Math.max(.1, Math.min(10, zoom * Math.exp(-e.deltaY * .001)));
  requestView();
}, {
  passive: false
});
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {
  for (const button of document.querySelectorAll('[data-view]')) button.setAttribute('aria-pressed',String(button===b));
  [yaw, pitch] = {
    iso: [-.65, .65],
    top: [-.35, Math.PI / 2 - .30],
    bottom: [-.35, -Math.PI / 2 + .30],
    front: [-.25, .30],
    side: [Math.PI / 2 - .25, .30],
    back: [Math.PI - .25, .30],
    left: [-Math.PI / 2 - .25, .30]
  }[b.dataset.view];
  orientation = camera(yaw, pitch);
  zoom = 1;
  panX = panY = 0;
  requestView();
});
let pending;
fields.oninput = e => {
  const input = e.target;
  if (input.type === 'range') {
    $(input.id.slice(1)).value = input.value;
    if (input.id.startsWith('sr')) lockBow(input.id.at(-1));
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(build);
  } else if (/^r[01]$/.test(input.id)) lockBow(input.id.at(-1));
};
fields.addEventListener('change', () => {
  cancelAnimationFrame(pending);
  build();
});
fields.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.type === 'number') e.target.blur();
});
function ask(title, message, value = null, ok = 'OK') {
  return new Promise(resolve => {
    let d = $('modal'),
      i = $('modalName');
    $('modalTitle').textContent = title;
    $('modalText').textContent = message;
    i.hidden = value === null;
    i.value = value ?? '';
    $('okModal').textContent = ok;
    let finish = v => {
      d.close();
      resolve(v);
    };
    $('modalForm').onsubmit = e => {
      e.preventDefault();
      if (value !== null && !i.value.trim()) return;
      finish(value === null ? true : i.value.trim());
    };
    $('cancelModal').onclick = () => finish(null);
    d.oncancel = e => {
      e.preventDefault();
      finish(null);
    };
    d.showModal();
    if (value !== null) {
      i.focus();
      i.select();
    }
  });
}
$('export').onclick = async () => {
  let name = await ask(tr('STL exportieren'), tr('Dateiname für die STL-Datei:'), $('presets').value || tr('meine-form'), tr('Exportieren'));
  if (name === null || !name.trim()) return;
  let buf = new ArrayBuffer(84 + 50 * mesh.length),
    v = new DataView(buf);
  v.setUint32(80, mesh.length, true);
  let o = 84;
  for (let i = 0; i < mesh.length; i++) {
    for (const vector of [faces[i].normal, ...mesh[i]]) for (const x of vector) {
      v.setFloat32(o, x, true);
      o += 4;
    }
    v.setUint16(o, 0, true);
    o += 2;
  }
  let url = URL.createObjectURL(new Blob([buf], {
      type: 'application/octet-stream'
    })),
    a = document.createElement('a');
  a.href = url;
  a.download = name.trim().replace(/[\\/:*?"<>|]/g, '_').replace(/\.stl$/i, '') + '.stl';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const key = 'formgenerator-pro-v1';
let saved = Object.create(null);
try {
  Object.assign(saved, JSON.parse(localStorage.getItem(key) || '{}'));
} catch (e) {}
Object.values(saved).forEach(normalize);
function refresh(name = '') {
  $('presets').value = name;
  $('presetLabel').textContent = name || tr('Form auswählen …');
  let list = $('presetList');
  list.replaceChildren();
  if (!Object.keys(saved).length) {
    let empty = document.createElement('small');
    empty.textContent = tr('Keine gespeicherten Formen');
    list.append(empty);
  }
  for (let k of Object.keys(saved).sort()) {
    let row = document.createElement('div');
    row.className = 'preset-row';
    let select = document.createElement('button');
    select.textContent = k;
    select.onclick = () => {
      $('presets').value = k;
      $('presets').onchange();
      refresh(k);
      $('presetMenu').open = false;
    };
    let exp = document.createElement('button');
    exp.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg>';
    exp.setAttribute('aria-label', document.documentElement.lang==='en'?'Download '+k+' as JSON':k+' als JSON herunterladen');
    exp.title = tr('Diese Form als JSON exportieren');
    exp.onclick = () => exportOne(k);
    let del = document.createElement('button');
    del.className = 'delete-preset';
    del.textContent = '×';
    del.title = tr('Diese Form löschen');
    del.setAttribute('aria-label', document.documentElement.lang==='en'?'Delete '+k:k+' löschen');
    del.onclick = () => deleteOne(k);
    row.append(select, exp, del);
    list.append(row);
  }
}
document.addEventListener('click', e => {
  if (!$('presetMenu').contains(e.target)) $('presetMenu').open = false;
});
function persist() {
  try {
    localStorage.setItem(key, JSON.stringify(saved));
    return true;
  } catch (e) {
    ask(tr('Speicherfehler'), tr('Lokales Speichern ist in diesem Browser nicht verfügbar.'));
    return false;
  }
}
$('store').onclick = async () => {
  let name = await ask(tr('Form speichern'), tr('Name der Form:'), $('presets').value || '', tr('Speichern'));
  if (!name || !name.trim()) return;
  name = name.trim();
  if (Object.hasOwn(saved, name) && !(await ask(tr('Form überschreiben'), tr('Vorhandene Form überschreiben?'), null, tr('Überschreiben')))) return;
  saved[name] = normalize(values());
  persist();
  refresh(name);
};
$('presets').onchange = () => {
  let name = $('presets').value;
  if (!name) return;
  for (let [id, label, v] of defs) $(id).value = saved[name][id] ?? v;
  for (let i = 0; i < 2; i++) if (saved[name]['shape' + i] === 'circle') {
    let a = i ? 'c' : 'a',
      b = i ? 'd' : 'b';
    $(b).value = $(a).value;
    $('r' + i).value = Number($(a).value) / 2;
    $('bow' + i).value = 0;
  }
  build();
};
async function deleteOne(k) {
  if (await ask(tr('Form löschen'), document.documentElement.lang==='en'?'Delete '+k+'?':'Form '+k+' löschen?', null, tr('Löschen'))) {
    let old = saved[k];
    delete saved[k];
    if (!persist()) saved[k] = old;
    refresh($('presets').value === k ? '' : $('presets').value);
  }
}
async function exportOne(k) {
  let name = await ask(tr('JSON exportieren'), (document.documentElement.lang==='en'?'Filename for ':'Dateiname für ')+k, k, tr('Exportieren'));
  if (!name) return;
  let url = URL.createObjectURL(new Blob([JSON.stringify({
      [k]: saved[k]
    }, null, 2)], {
      type: 'application/json'
    })),
    a = document.createElement('a');
  a.href = url;
  a.download = name.replace(/[\\/:*?"<>|]/g, '_').replace(/\.json$/i, '') + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
;
$('importJson').onclick = () => $('jsonFile').click();
async function parseShapes(file) {
  if (!/\.json$/i.test(file.name)) throw Error(tr('Nur JSON-Dateien'));
  const data = JSON.parse(await file.text());
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Object.keys(data).length) throw Error(tr('Keine gültigen Formen gefunden.'));
  const incoming = [];
  for (const [name, p] of Object.entries(data)) {
    if (!name.trim() || !p || typeof p !== 'object' || Array.isArray(p)) throw Error(tr('Ungültige Form: ') + name);
    for (const id of ['a', 'b', 'c', 'd', 'h']) if (typeof p[id] !== 'number' || !Number.isFinite(p[id]) || p[id] <= 0) throw Error(tr('Ungültige Maße: ') + name);
    const clean = Object.create(null);
    for (const [id,, v] of defs) {
      const x = p[id] ?? v;
      if (typeof x !== 'number' || !Number.isFinite(x) || x < 0) throw Error(tr('Ungültiger Wert: ') + id);
      clean[id] = x;
    }
    for (const id of ['shape0', 'shape1']) if (p[id] === 'circle') clean[id] = 'circle';
    incoming.push([name, normalize(clean)]);
  }
  return incoming;
}

let importing = false;
async function importShapes(files) {
  if (!files.length || importing || $('modal').open) return;
  importing = true;
  try {
    const errors = [], accepted = new Map();
    for (const file of files) {
      let entries;
      try {
        entries = await parseShapes(file);
      } catch (error) {
        errors.push(file.name + ': ' + error.message);
        continue;
      }
      for (const [name, shape] of entries) {
      if ((accepted.has(name) || Object.hasOwn(saved, name)) && !(await ask(tr('Form überschreiben'), tr('Form überschreiben')+' ('+name+')?', null, tr('Überschreiben')))) continue;
        accepted.set(name, shape);
      }
    }
    if (accepted.size) {
      const previous = saved;
      saved = Object.assign(Object.create(null), previous, Object.fromEntries(accepted));
      if (!persist()) { saved = previous; return; }
      refresh(Array.from(accepted.keys()).at(-1));
      $('presets').onchange();
    }
    const summary = tr('Importierte Formen') + ': ' + accepted.size;
    await ask(tr('JSON importieren'), errors.length ?
      summary + '\n\n' + tr('Nicht importiert') + '\n' + errors.join('\n') : summary);
  } finally {
    importing = false;
  }
}
$('jsonFile').onchange = event => {
  const files = Array.from(event.target.files);
  event.target.value = '';
  importShapes(files);
};
const zone = $('drop-zone');
function hideZone() { zone.hidden = true; }
function dragFiles(event) {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  zone.hidden = importing || $('modal').open;
  event.dataTransfer.dropEffect = zone.hidden ? 'none' : 'copy';
}
window.addEventListener('dragenter', dragFiles);
window.addEventListener('dragover', dragFiles);
window.addEventListener('dragleave', event => { if (!event.relatedTarget) hideZone(); });
window.addEventListener('dragend', hideZone);
window.addEventListener('blur', hideZone);
window.addEventListener('drop', event => {
  hideZone();
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  importShapes(Array.from(event.dataTransfer.files));
});
refresh();
// Scale the existing preview during the slide, then render at the final size.
const panel = $('orthos2d');
const observer = new ResizeObserver(() => {
  if (!panel.getAnimations().length) draw();
});
panel.ontransitionend = panel.ontransitioncancel = draw;
for (const id of ["cv", "top2", "front2", "side2", "bottom2"]) observer.observe($(id));
$("toggle2d").onclick = () => {
  const b = $("toggle2d"),
    open = b.getAttribute("aria-expanded") !== "true";
  b.setAttribute("aria-expanded", String(open));
  $("orthos2d").inert = !open;
  if (!panel.getAnimations().length) draw();
};
setupLanguage();
