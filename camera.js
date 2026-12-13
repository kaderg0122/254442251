// Kamera, otomatik okuma, üç aşamalı doğrulama, fener
const Kamera = (() => {
  let akis, zaman, onceki = null, sayac = 0, kilit = false, uyariBitis = 0, fenerAcik = false;
  const tuval = document.createElement('canvas');
  const ctx = tuval.getContext('2d', { willReadFrequently: true });

  async function baslat({ video, mesaj, uclu, sonuc }) {
    durdur();
    try {
      akis = await navigator.mediaDevices.getUserMedia({ audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    } catch (e) {
      mesaj(e.name === 'NotAllowedError' ? 'Kamera izni verilmedi. Tarayıcı ayarlarından izin verin.'
                                         : 'Kamera açılamadı: ' + e.message);
      return;
    }
    video.srcObject = akis; video.muted = true; video.playsInline = true;
    await video.play();

    const tara = () => {
      if (!akis) return;
      let bekle = 200;
      if (Date.now() >= uyariBitis && video.videoWidth) {
        const o = Math.min(1, 1280/Math.max(video.videoWidth, video.videoHeight));
        tuval.width = video.videoWidth*o; tuval.height = video.videoHeight*o;
        ctx.drawImage(video, 0, 0, tuval.width, tuval.height);
        const r = formOku(ctx.getImageData(0, 0, tuval.width, tuval.height));

        if (r.durum === 'isaretYok') { kilit = false; mesaj('Dört köşe işareti kadrajda görünmeli.'); }
        else if (r.durum === 'yanlisYon') {
          mesaj('Formu döndürün: üst kenar kameranın soluna bakmalı.');
          uyariBitis = Date.now() + 2000;                      // uyarı en az 2 sn kalır
        } else if (kilit) mesaj('Okundu. Yeni form için bunu kadrajdan çıkarın.');
        else if (r.no.includes('?')) mesaj('Öğrenci numarası okunamadı (her satırda tek işaret olmalı).');
        else {
          const imza = JSON.stringify([r.no, r.cevaplar]);
          sayac = imza === onceki ? sayac+1 : 1;               // farklıysa baştan başla
          onceki = imza;
          if (!uclu() || sayac === 3) {
            kilit = true; sayac = 0; onceki = null;
            sonuc(r);
          } else {
            mesaj(`✅ ${sayac}/3`);
            setTimeout(() => mesaj(''), 1000);
            bekle = 1100;                                      // sıradaki ayrı kare
          }
        }
      }
      zaman = setTimeout(tara, bekle);
    };
    tara();
  }

  function durdur() {
    clearTimeout(zaman);
    akis?.getTracks().forEach(t => t.stop());
    akis = null; onceki = null; sayac = 0; kilit = false; fenerAcik = false;
  }

  async function fener(mesaj) {
    const iz = akis?.getVideoTracks()[0];
    if (!iz) return mesaj('Önce kamerayı açın.');
    if (!iz.getCapabilities?.().torch) return mesaj('Bu cihaz fener kontrolünü desteklemiyor.');
    try {
      await iz.applyConstraints({ advanced: [{ torch: !fenerAcik }] });
      fenerAcik = !fenerAcik;
    } catch { mesaj('Fener değiştirilemedi.'); }
  }
  return { baslat, durdur, fener };
})();