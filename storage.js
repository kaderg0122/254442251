const KEY_STUDENTS = 'optik_students_v2';
const KEY_ANSWER = 'optik_answer';
const KEY_RESULTS = 'optik_results';

const DEFAULT_STUDENTS = [
  { no: '234442001', name: 'Halil Arslan' },
  { no: '234442003', name: 'Elif Karaca' },
  { no: '234442006', name: 'Mert Yıldırım' },
  { no: '234442007', name: 'Zeynep Aydın' },
  { no: '234442011', name: 'Kerem Demir' },
  { no: '254442251', name: 'Kader Gevşek' } // BURAYI KENDİ ADINLA DEĞİŞTİR
];

export function initData() {
  if (!localStorage.getItem(KEY_STUDENTS)) {
    localStorage.setItem(KEY_STUDENTS, JSON.stringify(DEFAULT_STUDENTS));
  }
}

export function getStudents() {
  return JSON.parse(localStorage.getItem(KEY_STUDENTS) || '[]');
}

export function findStudent(no) {
  return getStudents().find(s => s.no === no);
}

export function getAnswerKey() {
  const raw = localStorage.getItem(KEY_ANSWER);
  return raw ? JSON.parse(raw) : null;
}

export function saveAnswerKey(answers) {
  localStorage.setItem(KEY_ANSWER, JSON.stringify(answers));
}

export function deleteAnswerKey() {
  localStorage.removeItem(KEY_ANSWER);
}

export function getResults() {
  return JSON.parse(localStorage.getItem(KEY_RESULTS) || '[]');
}

export function saveResult(result) {
  let results = getResults();
  const idx = results.findIndex(r => r.no === result.no);
  if (idx >= 0) results[idx] = result;
  else results.push(result);
  localStorage.setItem(KEY_RESULTS, JSON.stringify(results));
}

export function deleteAllResults() {
  localStorage.removeItem(KEY_RESULTS);
}