# Notes - Multiplayer 2D Game

A realtime 2D browser game inspired by side-scrolling obstacle games (Badland-style), where up to **4 players** can play together.

## Features
- 4 players max per room.
- Realtime gameplay using Socket.IO.
- Join through `localhost` or share room links with friends.
- Works on keyboard (`Space`) and mouse/touch input.

## Run locally
```bash
npm install
npm start
```

Then open:
- `http://localhost:3000`

To invite friends (same network or tunneled public URL), send them:
- `http://<host>:3000/?room=<room-name>`

## Controls
- **Space** / **Click** / **Tap**: flap upward.

## Tech
- Node.js + Express
- Socket.IO
- HTML5 Canvas
