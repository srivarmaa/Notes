const socket = io();

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const joinForm = document.getElementById('join-form');
const statusEl = document.getElementById('status');
const scoreEl = document.getElementById('scoreboard');
const shareEl = document.getElementById('share');
const roomInput = document.getElementById('room');
const nameInput = document.getElementById('name');

const params = new URLSearchParams(window.location.search);
if (params.get('room')) {
  roomInput.value = params.get('room');
}

let state = null;
let playerId = null;

joinForm.addEventListener('submit', (event) => {
  event.preventDefault();
  socket.emit('join-room', {
    roomId: roomInput.value.trim() || 'lobby',
    name: nameInput.value.trim() || 'Pilot',
  });
  statusEl.textContent = 'Joining room...';
});

socket.on('joined', ({ roomId, playerId: joinedId }) => {
  playerId = joinedId;
  const joinLink = `${window.location.origin}/?room=${encodeURIComponent(roomId)}`;
  window.history.replaceState(null, '', `/?room=${encodeURIComponent(roomId)}`);
  statusEl.textContent = `Connected to room: ${roomId}`;
  shareEl.innerHTML = `Share this link with up to 3 friends:<br><a href="${joinLink}">${joinLink}</a>`;
});

socket.on('join-denied', ({ reason }) => {
  statusEl.textContent = reason;
});

socket.on('state', (nextState) => {
  state = nextState;
  draw();
  updateScoreboard();
});

function flap() {
  socket.emit('flap');
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    flap();
  }
});
canvas.addEventListener('mousedown', flap);
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  flap();
});

function updateScoreboard() {
  if (!state) return;
  const rows = state.players
    .sort((a, b) => b.score - a.score)
    .map((p) => {
      const me = p.id === playerId ? ' (You)' : '';
      const alive = p.alive ? '🟢' : '💀';
      return `<li>${alive} <strong style="color:${p.color}">${p.name}</strong>${me} - ${p.score}</li>`;
    })
    .join('');
  scoreEl.innerHTML = rows || '<li>No players yet</li>';
}

function drawBackground(distance) {
  const offset = (distance * 0.25) % canvas.width;
  for (let i = -1; i < 2; i += 1) {
    const x = i * canvas.width - offset;

    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.ellipse(x + 200, 170, 130, 50, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(125, 211, 252, 0.08)';
    ctx.fillRect(x + 70, canvas.height - 180, 260, 200);
    ctx.fillRect(x + 420, canvas.height - 220, 180, 240);
    ctx.fillRect(x + 760, canvas.height - 190, 280, 210);
  }
}

function draw() {
  if (!state) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawBackground(state.game.distance);

  for (const obstacle of state.obstacles) {
    ctx.fillStyle = '#2ea043';
    ctx.fillRect(obstacle.x, 0, obstacle.width, obstacle.gapTop);
    ctx.fillRect(obstacle.x, obstacle.gapBottom, obstacle.width, canvas.height - obstacle.gapBottom);

    ctx.fillStyle = '#238636';
    ctx.fillRect(obstacle.x - 8, obstacle.gapTop - 20, obstacle.width + 16, 20);
    ctx.fillRect(obstacle.x - 8, obstacle.gapBottom, obstacle.width + 16, 20);
  }

  for (const p of state.players) {
    ctx.globalAlpha = p.alive ? 1 : 0.35;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0d1117';
    ctx.beginPath();
    ctx.arc(p.x + 7, p.y - 5, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f0f6fc';
    ctx.font = '13px sans-serif';
    ctx.fillText(p.name, p.x - 18, p.y - 30);
  }

  ctx.globalAlpha = 1;
  ctx.fillStyle = '#e6edf3';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`Distance ${state.game.distance}m`, 24, 38);

  if (state.players.length === 0) {
    ctx.font = '24px sans-serif';
    ctx.fillText('Join a room to start playing.', canvas.width / 2 - 140, canvas.height / 2);
  }
}

draw();
