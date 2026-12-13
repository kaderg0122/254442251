// Görüntü işleme. Ölçüler form.html'den alındı (milimetre).
const YERLESIM = {
  kose: [[17.5,17.5],[192.5,17.5],[192.5,279.5],[17.5,279.5]], // SolÜst, SağÜst, SağAlt(daire), SolAlt
  no:    { x: 60, y: 62, dx: 10, dy: 8 },                      // 9 satır x 10 rakam
  cevap: { x: [31,88.5,146], y: 145, dx: 9, dy: 13 },
  r: 2.2, esik: 0.45                                           // örnekleme yarıçapı, doluluk sınırı
};

// 1) Gri tonlama + uyarlamalı eşikleme (integral görüntü ile yerel ortalama)
function ikili({ data, width: w, height: h }) {
  const g = new Uint8Array(w*h), s = new Float64Array((w+1)*(h+1)), b = new Uint8Array(w*h);
  for (let y = 0; y < h; y++) for (let x = 0, t = 0; x < w; x++) {
    const i = y*w+x;
    g[i] = 0.299*data[i*4] + 0.587*data[i*4+1] + 0.114*data[i*4+2];
    t += g[i]; s[(y+1)*(w+1)+x+1] = s[y*(w+1)+x+1] + t;
  }
  const k = Math.round(Math.max(w,h)/24);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0,x-k), x1 = Math.min(w,x+k+1), y0 = Math.max(0,y-k), y1 = Math.min(h,y+k+1);
    const ort = (s[y1*(w+1)+x1]-s[y0*(w+1)+x1]-s[y1*(w+1)+x0]+s[y0*(w+1)+x0]) / ((x1-x0)*(y1-y0));
    b[y*w+x] = g[y*w+x] < ort*0.75 ? 1 : 0;               // 1 = siyah
  }
  return b;
}

// 2) Bağlantılı bileşen analizi: içi boş kare ve daireleri bul
function isaretler(b, w, h) {
  const gorulen = new Uint8Array(w*h), kare = [], daire = [], min = Math.max(w,h)*0.018;
  for (let i = 0; i < w*h; i++) {
    if (!b[i] || gorulen[i]) continue;
    const p = [i]; gorulen[i] = 1;
    let x0 = w, x1 = 0, y0 = h, y1 = 0, sx = 0, sy = 0;
    for (let n = 0; n < p.length; n++) {
      const x = p[n]%w, y = (p[n]/w)|0;
      sx += x; sy += y;
      x0 = Math.min(x0,x); x1 = Math.max(x1,x); y0 = Math.min(y0,y); y1 = Math.max(y1,y);
      for (const [a,c] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]) {
        const j = c*w+a;
        if (a >= 0 && a < w && c >= 0 && c < h && b[j] && !gorulen[j]) { gorulen[j] = 1; p.push(j); }
      }
    }
    const en = x1-x0+1, boy = y1-y0+1, oran = p.length/(en*boy);
    if (en < min || boy < min || en/boy > 1.5 || boy/en > 1.5 || oran < 0.22 || oran > 0.75) continue;
    const cx = sx/p.length, cy = sy/p.length;
    let kisa = 1e9, uzun = 0;
    for (const j of p) { const d = Math.hypot(j%w-cx, ((j/w)|0)-cy); kisa = Math.min(kisa,d); uzun = Math.max(uzun,d); }
    if (kisa < Math.min(en,boy)*0.22) continue;           // ortası boş değil
    // karede en uzak/en yakın uzaklık oranı büyük (~2.1), dairede küçük (~1.6)
    (uzun/kisa > 1.85 ? kare : daire).push({ x: cx, y: cy, boyut: en*boy });
  }
  const buyuk = (a, c) => c.boyut - a.boyut;
  return { kare: kare.sort(buyuk).slice(0,3), daire: daire.sort(buyuk)[0] };
}

// 3) Homografi: form koordinatı -> kamera koordinatı (8 bilinmeyen, Gauss yok etme)
function homografi(kaynak, hedef) {
  const A = [];
  kaynak.forEach(([x,y], i) => {
    const [u,v] = hedef[i];
    A.push([x,y,1,0,0,0,-u*x,-u*y,u], [0,0,0,x,y,1,-v*x,-v*y,v]);
  });
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c+1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c],A[p]] = [A[p],A[c]];
    for (let r = 0; r < 8; r++) if (r !== c) {
      const f = A[r][c]/A[c][c];
      for (let k = c; k < 9; k++) A[r][k] -= f*A[c][k];
    }
  }
  const m = A.map((r,i) => r[8]/r[i]);
  return (x,y) => { const d = m[6]*x+m[7]*y+1; return [(m[0]*x+m[1]*y+m[2])/d, (m[3]*x+m[4]*y+m[5])/d]; };
}

function formOku(img) {
  const { width: w, height: h } = img, b = ikili(img), { kare, daire } = isaretler(b, w, h);
  if (kare.length < 3 || !daire) return { durum: 'isaretYok' };
  // Daire = sağ alt. Ona en uzak kare = sol üst; diğerleri çapraz çarpımla ayrılır.
  const uzak = p => Math.hypot(p.x-daire.x, p.y-daire.y);
  const [su, ...diger] = [...kare].sort((a,c) => uzak(c)-uzak(a));
  const capraz = p => (daire.x-su.x)*(p.y-su.y) - (daire.y-su.y)*(p.x-su.x);
  const [sagUst, solAlt] = diger.sort((a,c) => capraz(a)-capraz(c));
  const k = [su, sagUst, daire, solAlt];
  // Doğru tutuş (üst kenar solda): daire görüntünün sağ üstünde olmalı
  const mx = k.reduce((t,p) => t+p.x, 0)/4, my = k.reduce((t,p) => t+p.y, 0)/4;
  if (!(daire.x > mx && daire.y < my)) return { durum: 'yanlisYon' };

  const H = homografi(YERLESIM.kose, k.map(p => [p.x,p.y]));
  // 4) Baloncuk doluluk oranı
  const doluluk = (cx, cy) => {
    let siyah = 0, top = 0;
    const r = YERLESIM.r;
    for (let dy = -r; dy <= r; dy += 0.4) for (let dx = -r; dx <= r; dx += 0.4) {
      if (dx*dx+dy*dy > r*r) continue;
      const [u,v] = H(cx+dx, cy+dy);
      siyah += b[Math.round(v)*w+Math.round(u)] || 0; top++;
    }
    return siyah/top;
  };
  const secili = (n, x, y, dx) => [...Array(n).keys()].filter(i => doluluk(x+i*dx, y) > YERLESIM.esik);
  const N = YERLESIM.no, C = YERLESIM.cevap;
  const no = [...Array(9).keys()].map(i => {
    const s = secili(10, N.x, N.y+i*N.dy, N.dx);
    return s.length === 1 ? s[0] : '?';
  }).join('');
  const cevaplar = [...Array(25).keys()].map(q => {
    const s = secili(5, C.x[(q/10)|0], C.y+(q%10)*C.dy, C.dx);
    return !s.length ? '' : s.length > 1 ? 'M' : 'ABCDE'[s[0]];   // '' boş, M mükerrer
  });
  return { durum: 'tamam', no, cevaplar };
}
if (typeof module !== 'undefined') module.exports = { formOku };
