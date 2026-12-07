const exercises = {
  pull: ['턱걸이', 4], push: ['푸쉬업', 8], dip: ['딥스', 5],
  squat: ['스쿼트', 12], weighted: ['중량 풀업', 4]
};
const $ = id => document.getElementById(id);
const prefix = 'hydro.overload.v1.';
const day = () => new Date().toLocaleDateString('sv-SE');
let id = localStorage.getItem(prefix+'selected');
if (!Object.hasOwn(exercises,id)) id = 'pull';
let today;
let target;
const key = suffix => prefix + id + '.' + suffix;
const read = k => JSON.parse(localStorage.getItem(k) || 'null');
function write(k, value) {
  try { localStorage.setItem(k, JSON.stringify(value)); return true; }
  catch { $('notice').textContent = '브라우저 저장 공간을 확인해 주세요. 기록을 저장하지 못했어요.'; return false; }
}
const settings = () => read(key('config')) || {base: exercises[id][1], count: 3, startKg: 2.5, stepKg: 2.5};
const total = reps => reps.reduce((a,b) => a+b, 0);
function sessions() {
  const start = key('log.');
  return Object.keys(localStorage).filter(k => k.startsWith(start)).sort().map(k => read(k));
}
function recommend(config, history) {
  const last = history.at(-1);
  const initial = Array(config.count).fill(config.base);
  if (!last) return {reps: initial, kg: id === 'weighted' ? config.startKg : 0, reason: '첫 운동의 시작값이에요. 평소 가능한 횟수와 세트 수로 기준을 맞춰 주세요.'};
  const kg = last.kg;
  const reps = initial.map((n,i) => last.goal[i] ?? n);
  const achieved = (record, goals) => goals.every((n,i) => record.reps[i] >= n);
  if (!achieved(last,reps)) {
    const prev = history.at(-2);
    if (prev && prev.kg === kg && !achieved(prev,prev.goal)) {
      return {reps: reps.map((n,i) => Math.max(1,Math.min(n,last.reps[i] ?? n))), kg, reason: '두 번 연속 목표를 채우지 못해 최근 완료한 횟수에 맞췄어요.'};
    }
    return {reps, kg, reason: '지난번에 남은 반복이 있어요. 같은 목표에 다시 도전해요.'};
  }
  if (last.effort !== 'room') return {reps, kg, reason: '지난 운동은 마지막 세트가 빠듯했어요. 이번에도 같은 목표를 유지해요.'};
  reps.forEach((n,i) => { reps[i] = Math.min(100,Math.max(n,last.reps[i])); });
  if (id === 'weighted' && Math.min(...reps) >= Math.max(8,config.base) && kg + config.stepKg <= 300) {
    return {reps: initial, kg: kg + config.stepKg, reason: '모든 세트에서 상단 목표를 여유 있게 달성해 설정한 단위만큼 증량했어요.'};
  }
  const i = reps.indexOf(Math.min(...reps));
  if (reps[i] >= 100) return {reps, kg, reason:'설정 가능한 반복 상한에 도달해 목표를 유지해요.'};
  reps[i]++;
  return {reps, kg, reason: '지난 목표를 달성하고 2회 이상 여유가 있어 한 세트에 1회를 더했어요.'};
}
function drawProgress(logs) {
  if (!logs.length) {
    $('trend').innerHTML = '<p class="empty">첫 세션을 저장하면 총 반복 수의 변화가 여기에 보여요.</p>';
    $('history').innerHTML = '<p class="empty">아직 저장한 운동이 없어요.</p>'; return;
  }
  const last = logs.at(-1), prev = logs.at(-2);
  const comparable = logs.filter(r => r.kg === last.kg && r.reps.length === last.reps.length);
  const sample = comparable.slice(-7);
  const peak = Math.max(1,...sample.map(r => total(r.reps)));
  const difference = total(last.reps) - (comparable.length > 1 ? total(comparable.at(-2).reps) : 0);
  const changed = prev && last.kg !== prev.kg;
  const signed = n => (n > 0 ? '+' : '') + n;
  const headline = changed ? '추가 중량 ' + signed(last.kg-prev.kg) + ' kg' : comparable.length < 2 ? '첫 비교 기준' : difference === 0 ? '반복 수 유지' : '총 반복 ' + signed(difference) + '회';
  $('trend').innerHTML = '<div class="kpi">'+headline+'</div><small>'+last.reps.length+'세트 · '+(id === 'weighted' ? '추가 '+last.kg+' kg' : '맨몸')+'에서의 총 반복 수</small><div class="plot">'+sample.map(r => '<div class="bar">'+total(r.reps)+'<i style="height:'+Math.max(2,Math.round(62*total(r.reps)/peak))+'px"></i>'+r.date.slice(5).replace('-','/')+'</div>').join('')+'</div>';
  $('history').innerHTML = logs.slice(-5).reverse().map(r => '<div class="historyRow"><div>'+r.date+'<small>'+(id === 'weighted' ? '+'+r.kg+' kg' : '맨몸')+' · '+r.reps.length+'세트</small></div><strong>'+r.reps.join(' · ')+'회<small>총 '+total(r.reps)+'회</small></strong></div>').join('');
}
function render() {
  today = day();
  const logs = sessions(), saved = logs.find(r => r.date === today);
  const draft = read(key('draft.'+today));
  target = saved ? {reps:saved.goal, kg:saved.targetKg, reason:'오늘 저장한 세션이에요. 실제 수행 기록을 수정할 수 있어요.'} : recommend(settings(),logs.filter(r => r.date < today));
  $('date').textContent = new Date().toLocaleDateString('ko-KR',{month:'long', day:'numeric',weekday:'long'});
  $('exercise').textContent = exercises[id][0];
  $('goal').textContent = (id === 'weighted' ? '+'+target.kg+' kg · ' : '') + target.reps.join(' · ')+'회';
  $('reason').textContent = target.reason;
  if (saved) {
    const next = recommend(settings(),logs.filter(r => r.date <= today));
    $('reason').textContent = '다음 운동 목표 · '+(id === 'weighted' ? '+'+next.kg+' kg · ' : '')+next.reps.join(' · ')+'회. '+next.reason;
  }
  const actual = draft || saved;
  $('load').innerHTML = id === 'weighted' ? '<label>실제 추가 중량 <input id="kg" required type="number" min="0" max="300" step="0.25"> kg</label>' : '';
  if ($('kg')) $('kg').value = actual?.kg ?? target.kg;
  $('sets').innerHTML = target.reps.map((n,i) => '<div class="row"><b>'+(i+1)+'세트</b><span>목표 '+n+'회</span><label><input aria-label="'+(i+1)+'세트 실제 반복 수" type="number" min="0" max="999" required inputmode="numeric" placeholder="0"> 회</label></div>').join('');
  document.querySelectorAll('#sets input').forEach((el,i) => el.value = actual?.reps[i] ?? '');
  $('effort').required = true;
  $('effort').value = actual?.effort || '';
  $('save').textContent = saved ? '오늘 기록 수정' : '오늘 기록 저장';
  $('notice').textContent = '';
  for (const btn of $('exercises').children) btn.setAttribute('aria-pressed',btn.dataset.id === id);
  drawProgress(logs);
}
function values() {
  return {reps:[...document.querySelectorAll('#sets input')].map(el => el.value), kg:$('kg')?.value ?? 0, effort:$('effort').value};
}
for (const [code,[name]] of Object.entries(exercises)) {
  const button = document.createElement('button');
  button.textContent = name;
  button.dataset.id = code;
  button.onclick = () => {id = code; localStorage.setItem(prefix+'selected',code); render();};
  $('exercises').append(button);
}
$('session').oninput = () => write(key('draft.'+today),values());
$('session').onsubmit = event => {
  event.preventDefault();
  const result = values(), reps = result.reps.map(Number);
  if (!total(reps)) { $('notice').textContent = '완료한 반복이 한 번 이상 있어야 저장할 수 있어요.'; return; }
  const date = today;
  if (!write(key('log.'+date),{date, reps, kg:Number(result.kg), effort:result.effort, goal:target.reps, targetKg:target.kg})) return;
  localStorage.removeItem(key('draft.'+date));
  render();
  $('notice').textContent = date+' 운동 기록을 저장했어요.';
};
$('settings').onclick = () => {
  const c = settings();
  for (const field of ['base','count','startKg','stepKg']) $(field).value = c[field];
  $('weightConfig').hidden = id !== 'weighted';
  $('config').showModal();
};
$('cancel').onclick = () => $('config').close();
$('configForm').onsubmit = event => {
  event.preventDefault();
  const config = Object.fromEntries(['base','count','startKg','stepKg'].map(k => [k,Number($(k).value)]));
  if (write(key('config'),config)) { $('config').close(); render(); $('notice').textContent = '기준을 저장했어요. 이미 저장한 세션은 기존 목표를 유지해요.'; }
};
window.addEventListener('focus',() => {if (day() !== today) render();});
window.addEventListener('storage',e => {if (e.key?.startsWith(key('log.'))) render();});
render();
