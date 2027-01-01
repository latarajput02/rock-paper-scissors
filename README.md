# RPS Arena — Rock Paper Scissors

A modern, responsive **Rock Paper Scissors** web game built with HTML, CSS, and JavaScript featuring **2–4 player choices** (Human pass-and-play or Computer AI, custom colors & names) and win-target modes.

## Features

- **Players Choice (2–4 Players)**:
  - Quick presets for **2 Players**, **3 Players**, or **4 Players**.
  - Customize every color slot (**Red**, **Green**, **Yellow**, **Blue**) as **Human**, **Computer (AI)**, or **Off**, with custom nicknames.
  - Choose match target: **First to 3**, **First to 5**, **First to 10**, or **Endless**.
  - Local pass-and-play hides each human player's pick (`🔒`) until everyone locks in.
- **Keyboard & Sound**:
  - Press `R` for Rock, `P` for Paper, or `S` for Scissors.
  - Synthesized Web Audio sound effects with a **Sound On / Muted** toggle.

## Project Structure

- `index.html` — Player setup lobby, RPS Arena, and Winner Podium modal.
- `style.css` — Responsive dark theme, player cards, move buttons, and modals.
- `js/engine.js` — Multi-player RPS rules, secret pick locking, and pairwise scoring.
- `js/ui.js` — Lobby controls, arena rendering, pass-and-play flow, and Web Audio SFX.

## Getting Started

1. Open `index.html` directly in any modern web browser, or serve the folder over HTTP (e.g., VS Code **Live Server**).
2. Pick **2 Players**, **3 Players**, or **4 Players**, customize names/AI, and click **Start Match**.
