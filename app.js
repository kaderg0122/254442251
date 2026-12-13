import { initData, getAnswerKey, saveAnswerKey, deleteAnswerKey, findStudent, getResults, saveResult, deleteAllResults } from './storage.js';

let scanMode = 'key';

const desktopView = document.getElementById('desktop-view');
const mobileView = document.getElementById('mobile-view');
const cameraModal = document.getElementById('camera-modal');
const scanMessage = document.getElementById('scan-message');
const video = document.getElementById('video');

window.addEventListener('DOMContentLoaded', () => {
  initData();
  checkDevice();
  setupTabs();
  setupButtons();
  updateKeyDisplay();
  updateResultsDisplay();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
});

function checkDevice() {
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  if (isMobile) {
    mobileView.classList.remove('hidden');
  } else {
    desktopView.classList.remove('hidden');
    const btn = document.querySelector('.desktop-card button');
    if(btn) btn.addEventListener('click', () => window.open('form.html', '_blank'));
  }
}

function setupTabs() {
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(tab.dataset.target).classList.add('active');
    });
  });
}

function setupButtons() {
  document.getElementById('btnScanKey').addEventListener('click', () => startScan('key'));
  document.getElementById('btnScanStudent').addEventListener('click', () => startScan('student'));
  
  document.getElementById('btnDeleteKey').addEventListener('click', () => {
    if(confirm('Cevap anahtarı silinsin mi?')) { 
        deleteAnswerKey(); updateKeyDisplay(); showPopup('Cevap anahtarı silindi.', 'ok'); 
    }
  });
  
  document.getElementById('btnCloseCamera').addEventListener('click', closeCamera);
  document.getElementById('btnPopupOk').addEventListener('click', () => document.getElementById('popup').classList.add('hidden'));
  
  document.getElementById('btnTorch').addEventListener('click', () => Kamera.fener(m => showPopup(m, 'err')));
  
  document.getElementById('btnExportCSV').addEventListener('click', exportCSV);
  
  document.getElementById('btnDeleteAll').addEventListener('click', () => {
    if(confirm('Tüm sonuçlar silinsin mi?')) { 
        deleteAllResults(); updateResultsDisplay(); showPopup('Sonuçlar silindi.', 'ok'); 
    }
  });
}

function startScan(mode) {
  scanMode = mode;
  if (mode === 'student' && !getAnswerKey()) {
    showPopup('Cevap anahtarı olmadan öğrenci formu okutulamaz!', 'err');
    return;
  }
  cameraModal.classList.remove('hidden');
  Kamera.baslat({
    video,
    mesaj: m => scanMessage.textContent = m,
    uclu: () => document.getElementById('chkVerify').checked,
    sonuc: onReadSuccess
  });
}

function closeCamera() {
  Kamera.durdur();
  cameraModal.classList.add('hidden');
}

function onReadSuccess({ no, cevaplar }) {
  closeCamera();
  if ((scanMode === 'key') !== (no === '000000000')) {
    showPopup(scanMode === 'key' ? 'Bu form cevap anahtarı değil (numara 000000000 olmalı).'
                                 : 'Bu form cevap anahtarı, öğrenci formu okutun.', 'err');
    return;
  }
  if (scanMode === 'key') {
    const temiz = cevaplar.map(c => c === 'M' ? '' : c);
    if (cevaplar.includes('M') || !temiz.some(Boolean)) {
      showPopup('Anahtarda her soruda en fazla bir işaret, toplamda en az bir cevap olmalı.', 'err');
      return;
    }
    saveAnswerKey(temiz);
    updateKeyDisplay();
    showPopup('Cevap anahtarı başarıyla kaydedildi.', 'ok');
    return;
  }
  const key = getAnswerKey();
  const student = findStudent(no);
  const details = key.map((k, i) => {
    if (!k) return 'none';                       // anahtarda olmayan soru sayılmaz
    const c = cevaplar[i];
    return !c ? 'empty' : c === 'M' ? 'duplicate' : c === k ? 'correct' : 'wrong';
  });
  const say = t => details.filter(d => d === t).length;
  const correct = say('correct'), empty = say('empty'), wrong = say('wrong') + say('duplicate');
  const score = Math.round(correct / key.filter(Boolean).length * 10000) / 100;
  saveResult({ no, name: student ? student.name : '', score, correct, wrong, empty, details, answers: cevaplar });
  updateResultsDisplay();
  showPopup(`Okundu! Puan: ${score}\nDoğru: ${correct} Yanlış: ${wrong} Boş: ${empty}`, 'ok');
}

function updateKeyDisplay() {
    const key = getAnswerKey();
    const status = document.getElementById('key-status');
    const display = document.getElementById('key-display');
    if (key) {
        status.textContent = "Cevap anahtarı yüklü.";
        display.innerHTML = key.map((ans, i) => `<div class="ans-box">${i+1}: ${ans || '-'}</div>`).join('');
    } else {
        status.textContent = "Henüz cevap anahtarı okutulmadı.";
        display.innerHTML = '';
    }
}

function updateResultsDisplay() {
    const results = getResults();
    const list = document.getElementById('results-list');
    list.innerHTML = '';
    results.forEach(r => {
        const div = document.createElement('div');
        div.className = 'card';
        div.style.marginTop = '10px';
        div.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <div><b>${r.no}</b><br><span class="small ad"></span></div>
                <div style="font-size:24px; font-weight:bold; color:var(--ok);">${r.score}</div>
            </div>
            <div class="small" style="margin-top:10px;">Doğru: ${r.correct} | Yanlış: ${r.wrong} | Boş: ${r.empty}</div>
        `;
        div.querySelector('.ad').textContent = r.name || 'Sistemde kayıtlı değil';
        div.insertAdjacentHTML('beforeend', '<div class="grid-answers">' + r.details.map((d, i) =>
          `<div class="ans-box ${d}">${i+1}: ${r.answers?.[i] || '-'}</div>`).join('') + '</div>');
        if (!findStudent(r.no)) {
          const giris = document.createElement('input');
          giris.className = 'input-inline';
          giris.placeholder = 'Ad Soyad girin';
          giris.value = r.name;
          giris.onchange = () => { saveResult({ ...r, name: giris.value.trim() }); updateResultsDisplay(); };
          div.appendChild(giris);
        }
        list.appendChild(div);
    });
}

function exportCSV() {
    const results = getResults();
    if (results.length === 0) { showPopup('Dışa aktarılacak sonuç yok.', 'err'); return; }
    let csv = "Ogrenci No,Ad Soyad,Puan,Dogru,Yanlis,Bos\n";
    results.forEach(r => { csv += `${r.no},"${r.name.replace(/"/g, '""')}",${r.score},${r.correct},${r.wrong},${r.empty}\n`; });
    const blob = new Blob(["\uFEFF" + csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "optik_sonuclar.csv";
    link.click();
}

function showPopup(msg, type) {
    const popup = document.getElementById('popup');
    const text = document.getElementById('popup-text');
    text.textContent = msg;
    popup.className = type; 
    popup.classList.remove('hidden');
}