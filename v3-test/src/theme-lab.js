const STORAGE_KEY = 'pokerV3TestThemeLab';

const THEMES = {
  casino: {
    name: 'Private Casino',
    variants: ['The Arrival', 'The Sharks', 'The High Roller'],
    vector: ['casino-arrival.svg', 'casino-predators.svg', 'casino-highroller.svg'],
    real: ['casino-arrival-real.webp', 'casino-predators-real.webp', 'casino-highroller-real.webp'],
    labels: ['PRIVATE TABLE', 'THE ROOM IS WATCHING', 'HIGH ROLLER'],
  },
  clockwork: {
    name: 'Clockwork',
    variants: ['Calibration', 'Pressure', 'Verdict'],
    vector: ['clockwork-calibration.svg', 'clockwork-pressure.svg', 'clockwork-verdict.svg'],
    real: ['clockwork-calibration-real.webp', 'clockwork-pressure-real.webp', 'clockwork-verdict-real.webp'],
    labels: ['CALIBRATION', 'PRESSURE EXCEEDS TOLERANCE', 'THE MACHINE HAS DECIDED'],
  },
  wonderland: {
    name: 'Wonderland',
    variants: ['Rabbit Hole', 'Queen’s Nightmare', 'The Cheshire Creator'],
    vector: ['wonderland-back.svg', 'wonderland-back.svg', 'wonderland-back.svg'],
    real: ['wonderland-back.svg', 'wonderland-back.svg', 'wonderland-back.svg'],
    labels: ['DOWN THE RABBIT HOLE', 'THE QUEEN’S VERDICT', 'WE ARE ALL MAD HERE'],
  },
};

const COPY = {
  casino: {
    allin: ['ALL IN', 'The room has gone quiet.', '2,480 chips · 62% before the river'],
    reveal: ['CARDS ON THE FELT', 'Nothing moves cheaply here.', 'A♠ A♥ · 81% when the money went in'],
    river: ['ONE CARD REMAINS', 'The sharks move at the edge of the light.', 'Nine cards change the winner'],
    showdown: ['THE ROOM CLOSES IN', 'Every wager has found its price.', 'Full house · aces over queens'],
    winner: ['ANNA WINS', 'The light belongs to one chair.', '2,480 chips · largest pot tonight'],
  },
  clockwork: {
    allin: ['CALCULATION BEGINS', 'No manual release.', 'Pot significance 1.24×'],
    reveal: ['CARDS UNDER INSPECTION', 'Tolerance narrows.', 'A♠ A♥ · 81% when the money went in'],
    river: ['FINAL INPUT', 'Pressure exceeds tolerance.', 'Nine cards alter the verdict'],
    showdown: ['VERDICT ASSEMBLING', 'The mechanism corrects itself.', 'Full house · aces over queens'],
    winner: ['ANNA WINS', 'Every component locks.', '2,480 chips · calculation complete'],
  },
  wonderland: {
    allin: ['THE PATH BENDS', 'Two horizons. Neither one is wrong.', 'Pot significance 1.24×'],
    reveal: ['WHO ARE YOU?', 'The cards remember another answer.', 'A♠ A♥ · 81% when the money went in'],
    river: ['ONE DOOR REMAINS', 'The clocks disagree.', 'Nine cards change the winner'],
    showdown: ['THE QUEEN’S VERDICT', 'The roses have changed colour.', 'Full house · aces over queens'],
    winner: ['ANNA WINS', 'The grin stays after the table goes dark.', '2,480 chips · largest pot tonight'],
  },
};

const DEFAULTS = {
  theme: 'casino', treatment: 'vector', variant: '0', moment: 'quiet', level: '1', copy: 'full', emoji: true,
  art: 90, dark: 28, glow: 60, texture: 65, particles: 45, motion: 65, speed: 100,
  reduced: false, autoCalm: true, sound: true, volume: 55,
};

const lab = document.querySelector('#lab');
const scene = document.querySelector('#scene');
const controls = document.querySelector('#controls');
const status = document.querySelector('#status');
const performanceBadge = document.querySelector('#performance');
const inputs = Object.fromEntries(Object.keys(DEFAULTS).map((key) => [key, document.querySelector('#' + key)]));
const outputs = Object.fromEntries(['art','dark','glow','texture','particles','motion','speed','volume'].map((key) => [key, document.querySelector('#' + key + 'Out')]));
let state = loadState();
let rotateIndex = 0;
let sequenceTimers = [];
let sceneTimer = 0;
let audio = null;
let fallback = 'full';

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return sanitize(Object.assign({}, DEFAULTS, saved));
  } catch (error) {
    return { ...DEFAULTS };
  }
}

function sanitize(value) {
  const result = { ...DEFAULTS };
  if (THEMES[value.theme]) result.theme = value.theme;
  if (['vector','real','compare'].includes(value.treatment)) result.treatment = value.treatment;
  if (['0','1','2','rotate'].includes(String(value.variant))) result.variant = String(value.variant);
  if (['quiet','allin','reveal','river','showdown','winner'].includes(value.moment)) result.moment = value.moment;
  if (['0','1','2','3'].includes(String(value.level))) result.level = String(value.level);
  if (['full','minimal','none'].includes(value.copy)) result.copy = value.copy;
  for (const key of ['emoji','reduced','autoCalm','sound']) result[key] = value[key] === undefined ? result[key] : !!value[key];
  for (const [key,min,max] of [['art',0,130],['dark',0,75],['glow',0,150],['texture',0,130],['particles',0,150],['motion',0,150],['speed',40,180],['volume',0,100]]) {
    const number = Number(value[key]);
    if (Number.isFinite(number)) result[key] = Math.max(min, Math.min(max, Math.round(number)));
  }
  return result;
}

function syncInputs() {
  for (const [key, input] of Object.entries(inputs)) {
    if (!input) continue;
    if (input.type === 'checkbox') input.checked = !!state[key];
    else input.value = String(state[key]);
  }
  rebuildVariants();
  updateOutputs();
}

function rebuildVariants() {
  const select = inputs.variant;
  const wanted = state.variant;
  while (select.firstChild) select.firstChild.remove();
  THEMES[state.theme].variants.forEach((name, index) => {
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = (index + 1) + ' · ' + name;
    select.append(option);
  });
  const rotate = document.createElement('option');
  rotate.value = 'rotate';
  rotate.textContent = 'Rotate automatically';
  select.append(rotate);
  select.value = wanted;
}

function updateOutputs() {
  for (const key of Object.keys(outputs)) outputs[key].textContent = state[key] + '%';
}

function activeVariant(advance = false) {
  if (state.variant !== 'rotate') return Number(state.variant) || 0;
  if (advance) rotateIndex = (rotateIndex + 1) % 3;
  return rotateIndex;
}

function asset(theme, treatment, variant) {
  const file = THEMES[theme][treatment === 'real' ? 'real' : 'vector'][variant];
  return `url("themes/${file}")`;
}

function applyState() {
  const variant = activeVariant(false);
  lab.dataset.theme = state.theme;
  lab.dataset.treatment = state.treatment;
  lab.dataset.variant = String(variant);
  lab.dataset.moment = state.moment;
  lab.dataset.level = state.level;
  lab.dataset.copy = state.copy;
  lab.dataset.emoji = String(state.emoji);
  lab.classList.toggle('reduced', state.reduced);
  lab.classList.toggle('force-motion', !state.reduced);
  lab.style.setProperty('--vector-image', asset(state.theme, 'vector', variant));
  lab.style.setProperty('--real-image', asset(state.theme, 'real', variant));
  lab.style.setProperty('--art-strength', state.art / 100);
  lab.style.setProperty('--darkness', state.dark / 100);
  lab.style.setProperty('--glow', state.glow / 100);
  lab.style.setProperty('--texture', state.texture / 100);
  const levelScale = [0, .78, 1.12, 1.42][Number(state.level)] || 0;
  lab.style.setProperty('--particles', Math.min(1.7, state.particles / 100 * levelScale));
  lab.style.setProperty('--motion', Math.min(1.7, state.motion / 100 * levelScale));
  lab.style.setProperty('--speed', state.speed / 100);
  document.querySelector('#worldName').textContent = THEMES[state.theme].name + ' · ' + THEMES[state.theme].variants[variant];
  updateOutputs();
  updateSceneImage();
}

function updateSceneImage() {
  const variant = activeVariant(false);
  const treatment = state.treatment === 'vector' ? 'vector' : 'real';
  scene.style.setProperty('--scene-image', asset(state.theme, treatment, variant));
}

function readInputs() {
  const previousTheme = state.theme;
  for (const [key, input] of Object.entries(inputs)) {
    if (!input) continue;
    state[key] = input.type === 'checkbox' ? input.checked : input.type === 'range' ? Number(input.value) : input.value;
  }
  state = sanitize(state);
  if (previousTheme !== state.theme) {
    state.variant = '0';
    rotateIndex = 0;
    rebuildVariants();
    inputs.variant.value = '0';
  }
  applyState();
}

function openControls(open) {
  lab.classList.toggle('controls-open', open);
  if (open) controls.querySelector('select,button,input')?.focus({ preventScroll: true });
  else document.querySelector('#showControls').focus({ preventScroll: true });
}

document.querySelector('#showControls').addEventListener('click', () => openControls(true));
document.querySelector('#openControls').addEventListener('click', () => openControls(true));
document.querySelector('#closeControls').addEventListener('click', () => openControls(false));
controls.addEventListener('input', readInputs);
controls.addEventListener('change', readInputs);

function sceneDuration(moment) {
  const level = Number(state.level);
  if (!level) return 600;
  const base = { allin: [0,1800,2500,3400], reveal:[0,1500,2200,3000], river:[0,2400,3600,4800], showdown:[0,2200,3300,4500], winner:[0,2600,3900,5200] }[moment];
  return Math.round((base ? base[level] : 2200) / (state.speed / 100));
}

function setSceneCopy(moment) {
  const variant = activeVariant(false);
  const copy = COPY[state.theme][moment] || COPY[state.theme].allin;
  document.querySelector('#sceneLabel').textContent = THEMES[state.theme].labels[variant];
  document.querySelector('#sceneTitle').textContent = copy[0];
  document.querySelector('#sceneSubtitle').textContent = copy[1];
  document.querySelector('#sceneFact').textContent = copy[2];
  const cards = scene.querySelectorAll('.scene-cards b');
  const pairs = moment === 'winner' || moment === 'showdown' ? [['A♠','A♥'],['K♠','K♦'],['J♥','5♥']][variant] : ['A♠','A♥'];
  cards[0].textContent = pairs[0];
  cards[1].textContent = pairs[1];
  cards[0].classList.toggle('red', /[♥♦]/.test(pairs[0]));
  cards[1].classList.toggle('red', /[♥♦]/.test(pairs[1]));
}

function clearTimers() {
  sequenceTimers.forEach(clearTimeout);
  sequenceTimers = [];
  clearTimeout(sceneTimer);
}

function hideScene() {
  clearTimeout(sceneTimer);
  scene.hidden = true;
  document.querySelector('#skipScene').hidden = true;
  state.moment = 'quiet';
  inputs.moment.value = 'quiet';
  lab.dataset.moment = 'quiet';
}

function showMoment(moment, fromSequence = false) {
  clearTimeout(sceneTimer);
  if (moment === 'quiet' || state.level === '0') {
    hideScene();
    return;
  }
  if (!fromSequence && state.variant === 'rotate') {
    activeVariant(true);
    applyState();
  }
  state.moment = moment;
  inputs.moment.value = moment;
  lab.dataset.moment = moment;
  updateSceneImage();
  setSceneCopy(moment);
  const duration = sceneDuration(moment);
  scene.style.setProperty('--scene-ms', duration + 'ms');
  scene.hidden = true;
  void scene.offsetWidth;
  scene.hidden = false;
  document.querySelector('#skipScene').hidden = false;
  playSound(moment);
  sceneTimer = setTimeout(() => {
    if (!fromSequence) hideScene();
  }, duration + 80);
}

document.querySelector('#runMoment').addEventListener('click', () => {
  openControls(false);
  showMoment(inputs.moment.value === 'quiet' ? 'allin' : inputs.moment.value);
});

document.querySelector('#runSequence').addEventListener('click', () => {
  clearTimers();
  openControls(false);
  if (state.variant === 'rotate') {
    activeVariant(true);
    applyState();
  }
  const events = ['allin','reveal','river','showdown','winner'];
  const target = [0,12000,19000,28000][Number(state.level)] || 1200;
  const weights = [.16,.17,.24,.19,.24];
  let elapsed = 0;
  events.forEach((moment, index) => {
    sequenceTimers.push(setTimeout(() => showMoment(moment, true), elapsed));
    elapsed += Math.round(target * weights[index] / (state.speed / 100));
  });
  sequenceTimers.push(setTimeout(hideScene, elapsed + 100));
});

document.querySelector('#skipScene').addEventListener('click', () => {
  clearTimers();
  hideScene();
  setStatus('Presentation skipped on this phone.');
});

// Procedural local sound. No audio file or network request is used.
function audioContext() {
  if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === 'suspended') audio.resume();
  return audio;
}

function tone(ctx, type, start, from, to, duration, gain) {
  const oscillator = ctx.createOscillator();
  const volume = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(1,to), start + duration);
  volume.gain.setValueAtTime(0.0001, start);
  volume.gain.exponentialRampToValueAtTime(Math.max(.0001,gain), start + .012);
  volume.gain.exponentialRampToValueAtTime(.0001, start + duration);
  oscillator.connect(volume).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + .02);
}

function noise(ctx, start, duration, gain, frequency) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i=0;i<length;i++) data[i] = (Math.random()*2-1) * Math.pow(1-i/length,2);
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const volume = ctx.createGain();
  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = frequency;
  volume.gain.value = gain;
  source.connect(filter).connect(volume).connect(ctx.destination);
  source.start(start);
}

function playSound(moment) {
  if (!state.sound || state.volume <= 0) return;
  try {
    const ctx = audioContext();
    const now = ctx.currentTime + .015;
    const v = state.volume / 100;
    if (state.theme === 'casino') {
      if (moment === 'river') { tone(ctx,'sine',now,72,52,.8,.18*v); tone(ctx,'triangle',now+.55,900,520,1.1,.08*v); }
      else if (moment === 'winner') { noise(ctx,now,.14,.18*v,1100); [0,.1,.2,.34].forEach((d,i)=>tone(ctx,'triangle',now+d,190+i*45,130,.18,.11*v)); tone(ctx,'sine',now+.52,82,58,1.3,.22*v); }
      else { noise(ctx,now,.1,.12*v,850); tone(ctx,'sine',now+.04,110,74,.7,.15*v); }
    } else if (state.theme === 'clockwork') {
      const count = moment === 'winner' ? 7 : moment === 'river' ? 10 : 4;
      for (let i=0;i<count;i++) tone(ctx,'square',now+i*.11,1300-i*38,900-i*25,.035,.035*v);
      if (moment === 'winner' || moment === 'showdown') { noise(ctx,now+.65,.45,.11*v,650); tone(ctx,'triangle',now+.82,220,82,.55,.24*v); }
    } else {
      [0,.16,.39,.71].forEach((d,i)=>tone(ctx,'sine',now+d,[880,660,990,550][i],[660,440,770,330][i],.45,.075*v));
      if (moment === 'winner') tone(ctx,'sine',now+.8,160,95,1.2,.16*v);
    }
  } catch (error) {
    setStatus('Sound is unavailable on this browser.');
  }
}

function configForExport() {
  const variant = activeVariant(false);
  return {
    schema: 1,
    theme: state.theme,
    treatment: state.treatment,
    variant: state.variant,
    resolvedVariant: variant,
    intensity: Number(state.level),
    theatricalCopy: state.copy,
    decorativeSuits: state.emoji,
    tuning: { art:state.art,darkness:state.dark,glow:state.glow,texture:state.texture,particles:state.particles,motion:state.motion,speed:state.speed },
    accessibility: { reducedMotion:state.reduced,autoPerformanceFallback:state.autoCalm },
    audio: { enabled:state.sound,volume:state.volume },
  };
}

function setStatus(message) {
  status.textContent = message;
  clearTimeout(setStatus.timer);
  setStatus.timer = setTimeout(() => { if (status.textContent === message) status.textContent = ''; }, 3500);
}

document.querySelector('#saveConfig').addEventListener('click', () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  setStatus('Saved on this phone.');
});

document.querySelector('#copyConfig').addEventListener('click', async () => {
  const text = JSON.stringify(configForExport(), null, 2);
  try {
    await navigator.clipboard.writeText(text);
    setStatus('Configuration JSON copied.');
  } catch (error) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly','');
    document.body.append(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    setStatus(copied ? 'Configuration JSON copied.' : 'Copy is blocked on this browser.');
  }
});

document.querySelector('#resetConfig').addEventListener('click', () => {
  state = { ...DEFAULTS };
  rotateIndex = 0;
  localStorage.removeItem(STORAGE_KEY);
  syncInputs();
  applyState();
  setStatus('Defaults restored.');
});

// FPS indicator and optional two-stage fallback. It never changes the chosen intensity.
let lastFrame = performance.now();
let frames = 0;
let lowWindows = 0;
let highWindows = 0;
function frame(now) {
  frames++;
  if (now - lastFrame >= 1000) {
    const fps = Math.round(frames * 1000 / (now - lastFrame));
    frames = 0;
    lastFrame = now;
    performanceBadge.querySelector('strong').textContent = fps + ' FPS';
    if (state.autoCalm && !state.reduced) {
      if (fps < 24) { lowWindows++; highWindows = 0; }
      else if (fps < 38) { lowWindows += .5; highWindows = 0; }
      else if (fps > 52) { highWindows++; lowWindows = Math.max(0,lowWindows-1); }
      else { lowWindows = Math.max(0,lowWindows-.25); highWindows = 0; }
      if (lowWindows >= 5) setFallback('static');
      else if (lowWindows >= 2) setFallback('reduced');
      else if (highWindows >= 4) setFallback('full');
    } else setFallback('full');
  }
  requestAnimationFrame(frame);
}

function setFallback(next) {
  if (fallback === next) return;
  fallback = next;
  lab.classList.remove('fallback-reduced','fallback-static');
  if (next !== 'full') lab.classList.add('fallback-' + next);
  performanceBadge.querySelector('span').textContent = next === 'full' ? 'Full detail' : next === 'reduced' ? 'Reduced detail' : 'Static fallback';
}

syncInputs();
applyState();
requestAnimationFrame(frame);
