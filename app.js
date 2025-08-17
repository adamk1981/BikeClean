/* Bike Coach App Logic with chooser-driven generator */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js');
  });
}
const countdownEl = document.getElementById('countdown');
const totalTimeEl = document.getElementById('total-time');
const cadenceEl = document.getElementById('cadence-val');
const resistanceEl = document.getElementById('resistance-val');
const startBtn = document.getElementById('start-btn');
const pauseBtn = document.getElementById('pause-btn');
const resetBtn = document.getElementById('reset-btn');
const progressBar = document.getElementById('progress-bar');

const chooser = document.getElementById('chooser');
const summaryText = document.getElementById('summary-text');
const buildBtn = document.getElementById('build-ride');
const typeButtons = Array.from(document.querySelectorAll('#step-type .pill'));
const timeButtons = Array.from(document.querySelectorAll('#step-time .pill'));
const diffButtons = Array.from(document.querySelectorAll('#step-difficulty .pill'));

let selections = { type: null, minutes: null, difficulty: null };
function updateSelection(group, value) {
  selections[group] = value;
  let buttons;
  if (group === 'type') buttons = typeButtons;
  if (group === 'minutes') buttons = timeButtons;
  if (group === 'difficulty') buttons = diffButtons;
  (buttons || []).forEach(b => {
    const attr = group === 'type' ? b.dataset.type :
                 group === 'minutes' ? b.dataset.min :
                 b.dataset.diff;
    b.setAttribute('aria-pressed', attr == value ? 'true' : 'false');
  });
  const parts = [];
  if (selections.type) parts.push(selections.type.toUpperCase());
  if (selections.minutes) parts.push(`${selections.minutes} min`);
  if (selections.difficulty) parts.push(selections.difficulty.toUpperCase());
  summaryText.textContent = parts.length ? parts.join(' • ') : 'Select options to build your ride.';
  buildBtn.disabled = !(selections.type && selections.minutes && selections.difficulty);
}
typeButtons.forEach(b => b.addEventListener('click', () => updateSelection('type', b.dataset.type)));
timeButtons.forEach(b => b.addEventListener('click', () => updateSelection('minutes', b.dataset.min)));
diffButtons.forEach(b => b.addEventListener('click', () => updateSelection('difficulty', b.dataset.diff)));

let ride = { segments: [], totalSeconds: 0 };
let segmentIdx = 0;
let segmentRemaining = 0;
let rideRemaining = 0;
let timerId = null;
let paused = false;
let started = false;

const confettiCanvas = document.getElementById('confetti');
const ctx = confettiCanvas.getContext('2d');
let confettiPieces = [];
function resizeCanvas() { confettiCanvas.width = innerWidth; confettiCanvas.height = innerHeight; }
addEventListener('resize', resizeCanvas); resizeCanvas();
function startConfetti() {
  confettiCanvas.classList.remove('hidden');
  confettiPieces = Array.from({length: 180}).map(() => ({
    x: Math.random() * confettiCanvas.width,
    y: -10 - Math.random() * confettiCanvas.height,
    r: 2 + Math.random() * 5,
    vy: 2 + Math.random() * 3,
    vx: (Math.random() - 0.5) * 2
  })); requestAnimationFrame(tickConfetti);
}
function stopConfetti() { confettiCanvas.classList.add('hidden'); confettiPieces = []; }
function tickConfetti() {
  ctx.clearRect(0,0,confettiCanvas.width, confettiCanvas.height);
  confettiPieces.forEach(p => { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI*2); ctx.fill();
    p.x += p.vx; p.y += p.vy; if (p.y > confettiCanvas.height + 10) { p.y = -10; p.x = Math.random() * confettiCanvas.width; } });
  if (confettiPieces.length) requestAnimationFrame(tickConfetti);
}
function fmt(seconds) { const m = Math.floor(seconds/60), s = seconds%60; return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0'); }
function updateProgress() { const done = ride.totalSeconds - rideRemaining; const pct = ride.totalSeconds ? (done/ride.totalSeconds)*100 : 0; progressBar.style.width = pct + '%'; }
function setHUDForSegment(idx) { const seg = ride.segments[idx]; if (!seg) return; cadenceEl.textContent = seg.cadence; resistanceEl.textContent = seg.resistance; }
async function goFullscreenLandscape() {
  try { if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen(); } catch {}
  try { if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch {}
}
function tick() {
  if (paused) return;
  if (rideRemaining <= 0) { clearInterval(timerId); timerId=null; countdownEl.textContent="00:00"; updateProgress(); startConfetti(); pauseBtn.disabled=true; return; }
  rideRemaining -= 1; segmentRemaining -= 1;
  if (segmentRemaining <= 0) { segmentIdx += 1; if (segmentIdx < ride.segments.length) { segmentRemaining = ride.segments[segmentIdx].minutes * 60; setHUDForSegment(segmentIdx); } }
  countdownEl.textContent = fmt(rideRemaining); updateProgress();
}
startBtn.addEventListener('click', async () => {
  if (!started) { await goFullscreenLandscape(); started = true; }
  if (!ride.segments.length) return;
  if (!timerId && rideRemaining === 0) {
    segmentIdx = 0; segmentRemaining = ride.segments[0].minutes * 60; rideRemaining = ride.totalSeconds; setHUDForSegment(0); stopConfetti();
  }
  paused = false; pauseBtn.textContent='Pause'; pauseBtn.disabled=false; resetBtn.disabled=false;
  if (!timerId) timerId = setInterval(tick, 1000);
});
pauseBtn.addEventListener('click', () => { if (!timerId) return; paused = !paused; pauseBtn.textContent = paused ? 'Resume' : 'Pause'; });
resetBtn.addEventListener('click', () => {
  if (timerId) clearInterval(timerId); timerId=null; paused=false; started=false;
  segmentIdx=0; rideRemaining=0; segmentRemaining=0; countdownEl.textContent='00:00';
  cadenceEl.textContent='--'; resistanceEl.textContent='--'; progressBar.style.width='0%'; stopConfetti();
  pauseBtn.disabled=true; resetBtn.disabled=true;
});
const DIFF_MULTIPLIER = {
  easy:    { cadence: 0.95, resistance: 0.85 },
  moderate:{ cadence: 1.00, resistance: 1.00 },
  hard:    { cadence: 1.05, resistance: 1.15 }
};
const PATTERNS = {
  endurance: [
    { minutes: 5, cadence: 85, resistance: 22 },
    { minutes: 5, cadence: 90, resistance: 24 },
    { minutes: 5, cadence: 92, resistance: 26 },
    { minutes: 5, cadence: 88, resistance: 24 }
  ],
  intervals: [
    { minutes: 3, cadence: 80, resistance: 22 },
    { minutes: 2, cadence: 95, resistance: 32 },
    { minutes: 3, cadence: 85, resistance: 24 },
    { minutes: 2, cadence: 100, resistance: 36 },
    { minutes: 3, cadence: 90, resistance: 26 },
    { minutes: 2, cadence: 102, resistance: 38 }
  ],
  hiit: [
    { minutes: 1, cadence: 90, resistance: 28 },
    { minutes: 1, cadence: 105, resistance: 40 },
    { minutes: 1, cadence: 88, resistance: 26 },
    { minutes: 1, cadence: 108, resistance: 42 },
    { minutes: 1, cadence: 90, resistance: 28 },
    { minutes: 1, cadence: 110, resistance: 44 }
  ],
  recovery: [
    { minutes: 5, cadence: 80, resistance: 18 },
    { minutes: 5, cadence: 82, resistance: 18 },
    { minutes: 5, cadence: 84, resistance: 20 },
    { minutes: 5, cadence: 80, resistance: 18 }
  ]
};
function scalePatternToMinutes(pattern, minutes) {
  const total = pattern.reduce((sum, s) => sum + s.minutes, 0);
  if (total === minutes) return pattern.slice();
  let out = [];
  while ((out.reduce((s,x)=>s+x.minutes,0)) < minutes) {
    out = out.concat(pattern);
    if (out.reduce((s,x)=>s+x.minutes,0) >= minutes) break;
  }
  let acc = 0;
  for (let i = 0; i < out.length; i++) {
    if (acc + out[i].minutes <= minutes) { acc += out[i].minutes; }
    else { out[i].minutes = Math.max(1, minutes - acc); out = out.slice(0, i+1); break; }
  }
  if (out.reduce((s,x)=>s+x.minutes,0) > minutes) {
    let sum = 0;
    for (let i=0;i<out.length;i++){
      if (sum + out[i].minutes > minutes) { out[i].minutes = Math.max(1, minutes - sum); out = out.slice(0, i+1); break; }
      sum += out[i].minutes;
    }
  }
  return out;
}
function applyDifficulty(segments, difficulty) {
  const mult = DIFF_MULTIPLIER[difficulty] || DIFF_MULTIPLIER.moderate;
  return segments.map(s => ({
    minutes: s.minutes,
    cadence: Math.round(s.cadence * mult.cadence),
    resistance: Math.max(1, Math.round(s.resistance * mult.resistance))
  }));
}
function buildRideFromSelections(sel) {
  const base = PATTERNS[sel.type]; const minutes = parseInt(sel.minutes, 10); const diff = sel.difficulty;
  if (!base || !minutes) return null;
  let segs = scalePatternToMinutes(base, minutes);
  segs = applyDifficulty(segs, diff);
  return { name: `${sel.type}-${minutes}-${diff}`, segments: segs, totalSeconds: minutes * 60 };
}
buildBtn.addEventListener('click', () => {
  const built = buildRideFromSelections(selections);
  if (!built) return;
  ride.segments = built.segments;
  ride.totalSeconds = built.totalSeconds;
  totalTimeEl.textContent = 'Total: ' + (ride.totalSeconds/60) + ' min';
  countdownEl.textContent = fmt(ride.totalSeconds);
  chooser.style.display = 'none';
  startBtn.disabled = false;
  segmentIdx = 0; segmentRemaining = 0; rideRemaining = 0;
  cadenceEl.textContent = '--'; resistanceEl.textContent = '--'; progressBar.style.width = '0%';
});

// Spotify hooks
const spotifyConnectBtn = document.getElementById('spotify-connect');
const spotifyPlayBtn = document.getElementById('spotify-play');
let spotifyPlayer = null; let spotifyConnected = false; let spotifyPaused = true;
function getSpotifyToken() { return localStorage.getItem('SPOTIFY_TOKEN') || ''; }
spotifyConnectBtn?.addEventListener('click', async () => {
  if (!window.Spotify) { const s = document.createElement('script'); s.src='https://sdk.scdn.co/spotify-player.js'; document.body.appendChild(s); }
  window.onSpotifyWebPlaybackSDKReady = () => {
    const token = getSpotifyToken(); if (!token) { alert('Missing Spotify token. See README.'); return; }
    spotifyPlayer = new Spotify.Player({ name:'Bike Coach', getOAuthToken: cb => cb(token), volume:0.8 });
    spotifyPlayer.addListener('ready', ({ device_id }) => { spotifyConnected=true; spotifyPlayBtn.disabled=false; alert('Spotify ready. Select device: Bike Coach.'); });
    spotifyPlayer.addListener('not_ready', ({ device_id }) => { spotifyConnected=false; spotifyPlayBtn.disabled=true; });
    spotifyPlayer.connect();
  };
});
spotifyPlayBtn?.addEventListener('click', async () => {
  if (!spotifyConnected) return;
  try {
    if (spotifyPaused) await fetch('https://api.spotify.com/v1/me/player/play', { method:'PUT', headers:{ 'Authorization':'Bearer '+getSpotifyToken() } });
    else await fetch('https://api.spotify.com/v1/me/player/pause', { method:'PUT', headers:{ 'Authorization':'Bearer '+getSpotifyToken() } });
    spotifyPaused = !spotifyPaused;
  } catch (e) { console.error(e); alert('Spotify request failed.'); }
});
