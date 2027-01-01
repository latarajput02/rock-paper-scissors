# RPS Arena — Rock Paper Scissors with Friends

A modern, responsive **Rock Paper Scissors** web game built with HTML, CSS, and JavaScript featuring **2–4 player choices** (Human or Computer AI, custom colors & names) and **online multiplayer with friend invites** via WebRTC (PeerJS).

## Features

- **Players Choice (2–4 Players)**:
  - Quick presets for **2 Players**, **3 Players**, or **4 Players**.
  - Customize every color slot (**Red**, **Green**, **Yellow**, **Blue**) as **Human**, **Computer (AI)**, or **Off**, with custom nicknames.
  - Choose match target: **First to 3**, **First to 5**, **First to 10**, or **Endless**.
  - Local pass-and-play hides each human player's pick until everyone locks in.
- **Invite Friends Online**:
  - Create a private online room and share the **Room Code** or one-click **Invite Link** (`?room=CODE`).
  - Friends can join directly, pick an open color, edit their name, and lock in their moves secretly before simultaneous reveal.
  - Live **emoji reactions** (`✊`, `🔥`, `😂`, `👏`, `😭`) and an in-game **Invite Friends** modal.
- **Keyboard & Sound**:
  - Press `R` for Rock, `P` for Paper, or `S` for Scissors.
  - Synthesized Web Audio sound effects with a **Sound On / Muted** toggle.

## Project Structure

- `index.html` — Lobby, online invite UI, RPS Arena, and modals.
- `style.css` — Responsive dark theme, player cards, move buttons, and modals.
- `js/engine.js` — Multi-player RPS rules, secret pick locking, pairwise scoring, and state sanitization.
- `js/network.js` — PeerJS WebRTC P2P room creation, invite links, and host-authoritative sync.
- `js/ui.js` — Lobby controls, arena rendering, pass-and-play flow, and Web Audio SFX.

## Getting Started

1. Open `index.html` directly in any modern web browser, or serve the folder over HTTP (e.g., VS Code **Live Server**).
2. Choose **Local / vs AI** to pick your players and start, or **Invite Friends Online** to create a room and share the invite link.
