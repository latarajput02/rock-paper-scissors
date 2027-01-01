// Depends on js/engine.js loaded before this script.

class SoundFX {
  constructor() {
    this.muted = false;
    this.ctx = null;
  }
  ensureCtx() {
    if (!this.ctx && typeof window.AudioContext !== "undefined") {
      this.ctx = new window.AudioContext();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }
  playTone(freq, duration = 0.09, type = "sine", gainVal = 0.11) {
    if (this.muted) return;
    this.ensureCtx();
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    gain.gain.setValueAtTime(gainVal, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }
  pick() {
    this.playTone(440, 0.07, "triangle", 0.1);
  }
  revealWin() {
    this.playTone(523, 0.09, "sine", 0.12);
    setTimeout(() => this.playTone(659, 0.12, "sine", 0.12), 80);
  }
  revealTie() {
    this.playTone(392, 0.12, "triangle", 0.1);
  }
  champion() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 0.18, "triangle", 0.13), i * 100);
    });
  }
}

const sfx = new SoundFX();

const KEY_SHORTCUTS = {
  r: "rock",
  p: "paper",
  s: "scissors",
};

// --- App State ---
let gameState = null;
let lastPlayersConfig = null;
let lastTargetScore = 5;

const localSlots = [
  { color: "red", type: "human", name: "You" },
  { color: "green", type: "bot", name: "Computer" },
  { color: "yellow", type: "off", name: "Yellow Bot" },
  { color: "blue", type: "off", name: "Blue Bot" },
];

// --- DOM Elements ---
const lobbyView = document.getElementById("lobby-view");
const gameView = document.getElementById("game-view");
const presetBtns = document.querySelectorAll(".preset-btn");
const localTargetSelect = document.getElementById("local-target-select");
const localSlotsEl = document.getElementById("local-slots");
const localErrorEl = document.getElementById("local-error");
const startLocalBtn = document.getElementById("start-local-btn");

const roundPillEl = document.getElementById("round-pill");
const soundToggleBtn = document.getElementById("sound-toggle-btn");
const backLobbyBtn = document.getElementById("back-lobby-btn");
const reactionToastEl = document.getElementById("reaction-toast");

const arenaPlayersEl = document.getElementById("arena-players");
const resultMessageEl = document.getElementById("result-message");
const choicesSectionEl = document.getElementById("choices-section");
const choiceBtns = document.querySelectorAll(".choice-btn");
const nextRoundBarEl = document.getElementById("next-round-bar");
const nextRoundBtn = document.getElementById("next-round-btn");

const winnerModal = document.getElementById("winner-modal");
const podiumListEl = document.getElementById("podium-list");
const playAgainBtn = document.getElementById("play-again-btn");
const modalLobbyBtn = document.getElementById("modal-lobby-btn");

// --- Lobby UI Logic ---
presetBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    presetBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const count = Number(btn.dataset.count);
    if (count === 2) {
      setLocalSlot(0, "human", "You");
      setLocalSlot(1, "bot", "Computer");
      setLocalSlot(2, "off", "Yellow Bot");
      setLocalSlot(3, "off", "Blue Bot");
    } else if (count === 3) {
      setLocalSlot(0, "human", "You");
      setLocalSlot(1, "bot", "Green Bot");
      setLocalSlot(2, "bot", "Yellow Bot");
      setLocalSlot(3, "off", "Blue Bot");
    } else {
      setLocalSlot(0, "human", "You");
      setLocalSlot(1, "bot", "Green Bot");
      setLocalSlot(2, "bot", "Yellow Bot");
      setLocalSlot(3, "bot", "Blue Bot");
    }
    renderLocalSlots();
  });
});

function setLocalSlot(index, type, defaultName) {
  localSlots[index].type = type;
  if (!localSlots[index].name || localSlots[index].name === "Computer" || localSlots[index].name.endsWith("Bot")) {
    localSlots[index].name = defaultName;
  }
}

function renderLocalSlots() {
  localSlotsEl.innerHTML = "";
  localSlots.forEach((slot, idx) => {
    const meta = COLOR_META[slot.color];
    const card = document.createElement("div");
    card.className = `slot-card ${slot.type === "off" ? "slot-off" : ""}`;
    card.style.setProperty("--slot-color", meta.hex);

    card.innerHTML = `
      <div class="slot-top">
        <span class="color-swatch" style="background:${meta.hex}"></span>
        <span class="slot-color-name">${meta.name}</span>
        <select class="slot-type-select" data-idx="${idx}" aria-label="${meta.name} player type">
          <option value="human" ${slot.type === "human" ? "selected" : ""}>👤 Human</option>
          <option value="bot" ${slot.type === "bot" ? "selected" : ""}>🤖 Computer</option>
          <option value="off" ${slot.type === "off" ? "selected" : ""}>⛔ Off</option>
        </select>
      </div>
      <input
        type="text"
        class="slot-name-input"
        data-idx="${idx}"
        maxlength="14"
        value="${escapeHtml(slot.name)}"
        ${slot.type === "off" ? "disabled" : ""}
        aria-label="${meta.name} player name"
      />
    `;
    localSlotsEl.appendChild(card);
  });

  localSlotsEl.querySelectorAll(".slot-type-select").forEach((sel) => {
    sel.addEventListener("change", (e) => {
      const i = Number(e.target.dataset.idx);
      const val = e.target.value;
      localSlots[i].type = val;
      if (val === "bot" && (localSlots[i].name === "You" || localSlots[i].name.startsWith("Player"))) {
        localSlots[i].name = `${COLOR_META[localSlots[i].color].name} Bot`;
      } else if (val === "human" && (localSlots[i].name === "Computer" || localSlots[i].name.endsWith("Bot"))) {
        localSlots[i].name = i === 0 ? "You" : `Player ${i + 1}`;
      }
      localErrorEl.textContent = "";
      renderLocalSlots();
    });
  });

  localSlotsEl.querySelectorAll(".slot-name-input").forEach((inp) => {
    inp.addEventListener("input", (e) => {
      localSlots[Number(e.target.dataset.idx)].name = e.target.value;
    });
  });
}

startLocalBtn.addEventListener("click", () => {
  const active = localSlots.filter((s) => s.type !== "off");
  if (active.length < 2) {
    localErrorEl.textContent = "Please enable at least 2 players to start.";
    return;
  }
  localErrorEl.textContent = "";
  lastPlayersConfig = active.map((s) => ({ ...s }));
  lastTargetScore = Number(localTargetSelect.value);
  gameState = createRpsState(lastPlayersConfig, lastTargetScore);
  enterGameView();
  renderGame();
});

// --- Game Arena Rendering & Interaction ---
function enterGameView() {
  lobbyView.classList.add("hidden");
  gameView.classList.remove("hidden");
  winnerModal.classList.add("hidden");
}

function renderGame() {
  if (!gameState) return;

  const targetText = gameState.targetScore > 0 ? ` • First to ${gameState.targetScore}` : "";
  roundPillEl.textContent = `Round ${gameState.round}${targetText}`;
  resultMessageEl.textContent = gameState.lastMessage;

  const isPicking = gameState.phase === "PICKING";
  const myIdx = isPicking ? gameState.localTurnIndex : -1;
  const canPick = isPicking && myIdx !== -1;

  arenaPlayersEl.innerHTML = "";
  gameState.players.forEach((p, idx) => {
    const meta = COLOR_META[p.color];
    const isMe = idx === myIdx;
    const isWinner = !isPicking && p.lastDelta > 0;

    let displayEmoji = "❔";
    let pickClass = "pick-display";
    if (isPicking) {
      if (p.pick) {
        displayEmoji = "🔒";
        pickClass += " locked";
      }
    } else if (p.pick && CHOICES[p.pick]) {
      displayEmoji = CHOICES[p.pick].emoji;
      pickClass += " pop";
    }

    const roleTag = p.type === "bot" ? "AI" : "HUMAN";
    const card = document.createElement("div");
    card.className = `arena-card ${isPicking && isMe ? "active-picker" : ""} ${isWinner ? "round-winner" : ""}`;
    card.style.setProperty("--p-color", meta.hex);

    card.innerHTML = `
      <div class="arena-card-head">
        <span class="arena-name">${escapeHtml(p.name)}</span>
        <span class="arena-tag">${roleTag}</span>
      </div>
      <div class="${pickClass}">${displayEmoji}</div>
      <div class="arena-score-row">
        <span>Score:</span>
        <span class="arena-score-val">${p.score}</span>
        ${!isPicking && p.lastDelta > 0 ? `<span class="delta-badge">+${p.lastDelta}</span>` : ""}
      </div>
    `;
    arenaPlayersEl.appendChild(card);
  });

  choicesSectionEl.classList.toggle("hidden", !isPicking);
  choiceBtns.forEach((btn) => {
    btn.disabled = !canPick;
  });

  nextRoundBarEl.classList.toggle("hidden", gameState.phase !== "REVEALED");
}

function handleChoice(choice) {
  if (!gameState || gameState.phase !== "PICKING") return;
  const myIdx = gameState.localTurnIndex;
  if (myIdx === -1) return;

  sfx.pick();
  submitPlayerPick(gameState, myIdx, choice);
  renderGame();

  if (gameState.phase === "GAME_OVER") {
    sfx.champion();
    showWinnerModal();
  } else if (gameState.phase === "REVEALED") {
    const anyWin = gameState.players.some((p) => p.lastDelta > 0);
    if (anyWin) sfx.revealWin();
    else sfx.revealTie();
  }
}

function handleNextRound() {
  if (!gameState || gameState.phase !== "REVEALED") return;
  startNextRound(gameState);
  renderGame();
}

function showWinnerModal() {
  const sorted = [...gameState.players].sort((a, b) => b.score - a.score);
  const medals = ["🥇", "🥈", "🥉", "4️⃣"];
  podiumListEl.innerHTML = "";
  sorted.forEach((p, i) => {
    const li = document.createElement("li");
    li.className = "podium-item";
    li.innerHTML = `
      <span>${medals[i] || ""}</span>
      <span class="color-swatch" style="background:${COLOR_META[p.color].hex}"></span>
      <span>${escapeHtml(p.name)}</span>
      <span class="podium-score">${p.score} pts</span>
    `;
    podiumListEl.appendChild(li);
  });
  winnerModal.classList.remove("hidden");
}

function showReactionToast(text) {
  reactionToastEl.textContent = text;
  reactionToastEl.classList.remove("hidden");
  clearTimeout(reactionToastEl._timer);
  reactionToastEl._timer = setTimeout(() => {
    reactionToastEl.classList.add("hidden");
  }, 2200);
}

function exitToLobby() {
  winnerModal.classList.add("hidden");
  gameView.classList.add("hidden");
  lobbyView.classList.remove("hidden");
  gameState = null;
}

// --- Event Listeners ---
choiceBtns.forEach((btn) => {
  btn.addEventListener("click", () => handleChoice(btn.dataset.choice));
});

nextRoundBtn.addEventListener("click", handleNextRound);

document.addEventListener("keydown", (e) => {
  if (gameView.classList.contains("hidden")) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (document.activeElement?.tagName === "INPUT") return;
  const choice = KEY_SHORTCUTS[e.key.toLowerCase()];
  if (choice) handleChoice(choice);
});

soundToggleBtn.addEventListener("click", () => {
  sfx.muted = !sfx.muted;
  soundToggleBtn.textContent = sfx.muted ? "🔇 Muted" : "🔊 Sound On";
});

backLobbyBtn.addEventListener("click", exitToLobby);
modalLobbyBtn.addEventListener("click", exitToLobby);

playAgainBtn.addEventListener("click", () => {
  if (!lastPlayersConfig) return;
  gameState = createRpsState(lastPlayersConfig, lastTargetScore);
  winnerModal.classList.add("hidden");
  renderGame();
});

document.querySelectorAll(".react-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const emoji = btn.dataset.emoji;
    const senderName = gameState?.players[0]?.name || "Player";
    showReactionToast(`${senderName}: ${emoji}`);
  });
});

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// --- Init ---
renderLocalSlots();
