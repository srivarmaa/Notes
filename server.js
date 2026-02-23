const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;
const TICK_RATE = 60;
const FRAME_MS = 1000 / TICK_RATE;
const GAME_WIDTH = 1200;
const GAME_HEIGHT = 700;
const MAX_PLAYERS = 4;

const rooms = new Map();

function createRoom(roomId) {
  return {
    roomId,
    players: new Map(),
    obstacles: [],
    phase: 0,
    distance: 0,
    spawnCooldown: 0,
    lastTick: Date.now(),
  };
}

function getOrCreateRoom(roomId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, createRoom(roomId));
  }
  return rooms.get(roomId);
}

function randomPlayerColor(seed) {
  const palette = ['#7ee787', '#ffa657', '#79c0ff', '#d2a8ff', '#ff7b72', '#f2cc60'];
  return palette[seed % palette.length];
}

function spawnPlayer(name, room) {
  const y = 160 + Math.random() * 380;
  return {
    id: crypto.randomUUID(),
    name: name || 'Pilot',
    x: 220,
    y,
    vy: 0,
    alive: true,
    score: Math.floor(room.distance),
    flapQueued: false,
    color: randomPlayerColor(room.players.size + Math.floor(Math.random() * 10)),
  };
}

function updateRoom(room, dt) {
  room.phase += dt;
  room.distance += 180 * dt;

  room.spawnCooldown -= dt;
  if (room.spawnCooldown <= 0) {
    const gapCenter = 150 + Math.random() * (GAME_HEIGHT - 300);
    const gapHeight = 165 + Math.random() * 90;
    const width = 80 + Math.random() * 60;
    room.obstacles.push({
      x: GAME_WIDTH + 80,
      width,
      gapTop: gapCenter - gapHeight / 2,
      gapBottom: gapCenter + gapHeight / 2,
      speed: 300 + Math.random() * 80,
      passedBy: new Set(),
    });
    room.spawnCooldown = 1.1 + Math.random() * 0.7;
  }

  for (const obstacle of room.obstacles) {
    obstacle.x -= obstacle.speed * dt;
  }
  room.obstacles = room.obstacles.filter((obstacle) => obstacle.x + obstacle.width > -40);

  for (const player of room.players.values()) {
    if (!player.alive) continue;

    if (player.flapQueued) {
      player.vy = -300;
      player.flapQueued = false;
    }

    player.vy += 820 * dt;
    player.y += player.vy * dt;

    if (player.y < 24 || player.y > GAME_HEIGHT - 24) {
      player.alive = false;
      continue;
    }

    for (const obstacle of room.obstacles) {
      const intersectsX = player.x + 20 > obstacle.x && player.x - 20 < obstacle.x + obstacle.width;
      if (!intersectsX) {
        if (!obstacle.passedBy.has(player.id) && player.x > obstacle.x + obstacle.width) {
          obstacle.passedBy.add(player.id);
          player.score += 8;
        }
        continue;
      }

      if (player.y - 20 < obstacle.gapTop || player.y + 20 > obstacle.gapBottom) {
        player.alive = false;
        break;
      }
    }

    if (player.alive) {
      player.score += dt * 5;
    }
  }
}

function roomState(room) {
  return {
    roomId: room.roomId,
    game: {
      width: GAME_WIDTH,
      height: GAME_HEIGHT,
      distance: Math.floor(room.distance),
    },
    players: [...room.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      x: p.x,
      y: p.y,
      alive: p.alive,
      score: Math.floor(p.score),
      color: p.color,
    })),
    obstacles: room.obstacles.map((o) => ({
      x: o.x,
      width: o.width,
      gapTop: o.gapTop,
      gapBottom: o.gapBottom,
    })),
  };
}

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    const dt = Math.min((now - room.lastTick) / 1000, 0.05);
    room.lastTick = now;

    if (room.players.size === 0) {
      room.obstacles = [];
      room.distance = 0;
      room.spawnCooldown = 0;
      continue;
    }

    updateRoom(room, dt);
    io.to(room.roomId).emit('state', roomState(room));
  }
}, FRAME_MS);

io.on('connection', (socket) => {
  socket.on('join-room', ({ roomId, name }) => {
    const safeRoom = (roomId || 'lobby').toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 24) || 'lobby';
    const room = getOrCreateRoom(safeRoom);

    if (room.players.size >= MAX_PLAYERS) {
      socket.emit('join-denied', { reason: 'Room is full (4 players max).' });
      return;
    }

    const player = spawnPlayer((name || 'Pilot').slice(0, 18), room);
    room.players.set(socket.id, player);
    socket.data.roomId = safeRoom;
    socket.data.playerId = player.id;
    socket.join(safeRoom);

    socket.emit('joined', {
      roomId: safeRoom,
      playerId: player.id,
      shareUrl: `/?room=${encodeURIComponent(safeRoom)}`,
    });

    io.to(safeRoom).emit('state', roomState(room));
  });

  socket.on('flap', () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;
    const player = room.players.get(socket.id);
    if (!player || !player.alive) return;
    player.flapQueued = true;
  });

  socket.on('disconnect', () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;
    room.players.delete(socket.id);
    if (room.players.size === 0) {
      rooms.delete(roomId);
    } else {
      io.to(roomId).emit('state', roomState(room));
    }
  });
});

app.use(express.static('public'));

app.get('/health', (_, res) => {
  res.json({ ok: true });
});

server.listen(PORT, () => {
  console.log(`Badland Lite server running on http://localhost:${PORT}`);
});
