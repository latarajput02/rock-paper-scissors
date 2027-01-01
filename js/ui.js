// Depends on js/engine.js and js/network.js loaded before this script.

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
let mode = "local";
let isOnlineMatch = false;
let gameState = null;
let lastPlayersConfig = null;
let lastTargetScore = 5;

const localSlots = [
  { color: "red", type: "human", name: "You" },
  { color: "green", type: "bot", name: "Computer" },
  { color: "yellow", type: "off", name: "Yellow Bot" },
  { color: "blue", type: "off", name: "Blue Bot" },
];

let onlineSlots = [
  { color: "red", mode: "host", name: "Host", peerId: null },
  { color: "green", mode: "open", name: "Waiting for friend...", peerId: null },
  { color: "yellow", mode: "open", name: "Waiting for friend...", peerId: null },
  { color: "blue", mode: "open", name: "Waiting for friend...", peerId: null },
];
let onlineTargetScore = 5;

// --- DOM Elements ---
const lobbyView = document.getElementById("lobby-view");
const gameView = document.getElementById("game-view");
const modeTabs = document.querySelectorAll(".mode-tab");
const localPanel = document.getElementById("local-panel");
const onlinePanel = document.getElementById("online-panel");
const presetBtns = document.querySelectorAll(".preset-btn");
const localTargetSelect = document.getElementById("local-target-select");
const localSlotsEl = document.getElementById("local-slots");
const localErrorEl = document.getElementById("local-error");
const startLocalBtn = document.getElementById("start-local-btn");

const onlineNameInput = document.getElementById("online-name-input");
const onlineEntryEl = document.getElementById("online-entry");
const createRoomBtn = document.getElementById("create-room-btn");
const joinCodeInput = document.getElementById("join-code-input");
const joinRoomBtn = document.getElementById("join-room-btn");
const onlineRoomLobbyEl = document.getElementById("online-room-lobby");
const lobbyRoomCodeEl = document.getElementById("lobby-room-code");
const lobbyInviteUrlEl = document.getElementById("lobby-invite-url");
const copyCodeBtn = document.getElementById("copy-code-btn");
const copyLinkBtn = document.getElementById("copy-link-btn");
const shareLinkBtn = document.getElementById("share-link-btn");
const localHostTipEl = document.getElementById("local-host-tip");
const onlineTargetSelect = document.getElementById("online-target-select");
const lobbyRoleBadgeEl = document.getElementById("lobby-role-badge");
const onlineSlotsEl = document.getElementById("online-slots");
const leaveRoomBtn = document.getElementById("leave-room-btn");
const startOnlineBtn = document.getElementById("start-online-btn");
const guestWaitingMsg = document.getElementById("guest-waiting-msg");
const onlineStatusEl = document.getElementById("online-status");
const onlineErrorEl = document.getElementById("online-error");

const roundPillEl = document.getElementById("round-pill");
const gameRoomBadgeEl = document.getElementById("game-room-badge");
const gameRoomCodeEl = document.getElementById("game-room-code");
const inviteIngameBtn = document.getElementById("invite-ingame-btn");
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

const inviteModal = document.getElementById("invite-modal");
const modalRoomCodeEl = document.getElementById("modal-room-code");
const modalInviteUrlEl = document.getElementById("modal-invite-url");
const modalCopyLinkBtn = document.getElementById("modal-copy-link-btn");
const closeInviteModalBtn = document.getElementById("close-invite-modal-btn");

// --- Network Manager ---
const net = new OnlineManager({
  onRoomCreated: ({ roomCode, peerId, hostName }) => {
    onlineStatusEl.textContent = "";
    onlineErrorEl.textContent = "";
    onlineSlots = [
      { color: "red", mode: "host", name: hostName || "Host", peerId },
      { color: "green", mode: "open", name: "Waiting for friend...", peerId: null },
      { color: "yellow", mode: "open", name: "Waiting for friend...", peerId: null },
      { color: "blue", mode: "open", name: "Waiting for friend...", peerId: null },
    ];
    showActiveRoomLobby(roomCode, true);
    renderOnlineSlots();
  },

  onGuestJoinRequest: ({ peerId, name, conn }) => {
    let slot = onlineSlots.find((s) => s.mode === "open");
    if (!slot) slot = onlineSlots.find((s) => s.mode === "bot");
    if (!slot) {
      conn.send({ type: "ROOM_FULL" });
      return;
    }
    slot.mode = "guest";
    slot.name = name || "Friend";
    slot.peerId = peerId;
    broadcastLobby();
    renderOnlineSlots();
  },

  onGuestUpdate: ({ peerId, name, color }) => {
    const currentSlot = onlineSlots.find((s) => s.peerId === peerId);
    if (!currentSlot) return;

    if (color && color !== currentSlot.color) {
      const targetSlot = onlineSlots.find((s) => s.color === color && s.mode === "open");
      if (targetSlot) {
        targetSlot.mode = "guest";
        targetSlot.name = name || currentSlot.name;
        targetSlot.peerId = peerId;
        currentSlot.mode = "open";
        currentSlot.name = "Waiting for friend...";
        currentSlot.peerId = null;
      }
    } else if (name) {
      currentSlot.name = name;
    }

    broadcastLobby();
    renderOnlineSlots();
  },

  onGuestLeft: (peerId) => {
    const slot = onlineSlots.find((s) => s.peerId === peerId);
    if (slot) {
      if (gameState && isOnlineMatch) {
        const p = gameState.players.find((pl) => pl.peerId === peerId);
        if (p) {
          p.type = "bot";
          p.peerId = null;
          p.name = `${p.name} (Bot)`;
          if (!p.pick && gameState.phase === "PICKING") {
            p.pick = getRandomChoice();
            if (gameState.players.every((pl) => Boolean(pl.pick))) {
              resolveRound(gameState);
            }
          }
          broadcastGameState();
          renderGame();
        }
      } else {
        slot.mode = "open";
        slot.name = "Waiting for friend...";
        slot.peerId = null;
        broadcastLobby();
        renderOnlineSlots();
      }
    }
  },

  onLobbyUpdate: (slots, targetScore) => {
    onlineSlots = slots;
    if (targetScore !== undefined) {
      onlineTargetScore = targetScore;
      onlineTargetSelect.value = String(targetScore);
    }
    onlineStatusEl.textContent = "";
    onlineErrorEl.textContent = "";
    showActiveRoomLobby(net.roomCode, false);
    renderOnlineSlots();
  },

  onGameStart: (state) => {
    isOnlineMatch = true;
    gameState = state;
    enterGameView();
    renderGame();
  },

  onStateUpdate: (state) => {
    const prevPhase = gameState?.phase;
    gameState = state;
    renderGame();
    if (state.phase === "GAME_OVER" && prevPhase !== "GAME_OVER") {
      sfx.champion();
      showWinnerModal();
    } else if (state.phase === "REVEALED" && prevPhase === "PICKING") {
      const anyWin = state.players.some((p) => p.lastDelta > 0);
      if (anyWin) sfx.revealWin();
      else sfx.revealTie();
    }
  },

  onRemotePick: (peerId, choice) => {
    if (!net.isHost || !gameState || gameState.phase !== "PICKING") return;
    const idx = gameState.players.findIndex((p) => p.peerId === peerId);
    if (idx === -1) return;
    submitPlayerPick(gameState, idx, choice);
    broadcastGameState();
    renderGame();
    if (gameState.phase === "GAME_OVER") {
      sfx.champion();
      showWinnerModal();
    } else if (gameState.phase === "REVEALED") {
      const anyWin = gameState.players.some((p) => p.lastDelta > 0);
      if (anyWin) sfx.revealWin();
      else sfx.revealTie();
    }
  },

  onReaction: ({ name, emoji }) => {
    showReactionToast(`${name}: ${emoji}`);
  },

  onError: (msg) => {
    onlineStatusEl.textContent = "";
    onlineErrorEl.textContent = msg;
    createRoomBtn.disabled = false;
    joinRoomBtn.disabled = false;
  },

  onDisconnect: (msg) => {
    onlineStatusEl.textContent = "";
    onlineErrorEl.textContent = msg;
    if (isOnlineMatch) {
      exitToLobby();
    } else {
      onlineEntryEl.classList.remove("hidden");
      onlineRoomLobbyEl.classList.add("hidden");
    }
  },
});

function broadcastLobby() {
  net.broadcast({ type: "LOBBY_UPDATE", slots: onlineSlots, targetScore: onlineTargetScore });
}

function broadcastGameState() {
  net.broadcastPerPeer((peerId) => ({
    type: "STATE_UPDATE",
    state: sanitizeStateForPeer(gameState, peerId),
  }));
}

// --- Lobby UI Logic ---
modeTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    mode = tab.dataset.mode;
    modeTabs.forEach((t) => {
      const active = t === tab;
      t.classList.toggle("active", active);
      t.setAttribute("aria-selected", active ? "true" : "false");
    });
    localPanel.classList.toggle("hidden", mode !== "local");
    onlinePanel.classList.toggle("hidden", mode !== "online");
    localErrorEl.textContent = "";
    onlineErrorEl.textContent = "";
  });
});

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
  isOnlineMatch = false;
  lastPlayersConfig = active.map((s) => ({ ...s }));
  lastTargetScore = Number(localTargetSelect.value);
  gameState = createRpsState(lastPlayersConfig, lastTargetScore);
  enterGameView();
  renderGame();
});

// --- Online Lobby Logic ---
createRoomBtn.addEventListener("click", () => {
  onlineErrorEl.textContent = "";
  if (!isPeerAvailable()) {
    onlineErrorEl.textContent = "Online service could not load. Check your internet connection or play Local / vs AI.";
    return;
  }
  onlineStatusEl.textContent = "Creating room...";
  createRoomBtn.disabled = true;
  net.createRoom(onlineNameInput.value.trim() || "Host");
});

joinRoomBtn.addEventListener("click", () => {
  onlineErrorEl.textContent = "";
  const code = joinCodeInput.value.trim().toUpperCase();
  if (!code) {
    onlineErrorEl.textContent = "Enter a room code to join.";
    return;
  }
  if (!isPeerAvailable()) {
    onlineErrorEl.textContent = "Online service could not load. Check your internet connection.";
    return;
  }
  onlineStatusEl.textContent = `Connecting to room ${code}...`;
  joinRoomBtn.disabled = true;
  net.joinRoom(code, onlineNameInput.value.trim() || "Friend");
});

onlineTargetSelect.addEventListener("change", () => {
  if (!net.isHost) return;
  onlineTargetScore = Number(onlineTargetSelect.value);
  broadcastLobby();
});

function showActiveRoomLobby(roomCode, isHost) {
  createRoomBtn.disabled = false;
  joinRoomBtn.disabled = false;
  onlineEntryEl.classList.add("hidden");
  onlineRoomLobbyEl.classList.remove("hidden");
  lobbyRoomCodeEl.textContent = roomCode;
  lobbyInviteUrlEl.value = getInviteUrl(roomCode);
  lobbyRoleBadgeEl.textContent = isHost ? "Host" : "Guest";
  onlineTargetSelect.disabled = !isHost;
  startOnlineBtn.classList.toggle("hidden", !isHost);
  guestWaitingMsg.classList.toggle("hidden", isHost);

  const isLocalFileOrHost =
    window.location.protocol === "file:" ||
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1";
  if (localHostTipEl) {
    if (isLocalFileOrHost && isHost) {
      localHostTipEl.textContent =
        "💡 Local mode: Open the Invite Link in another tab on this PC to test, or deploy this folder (e.g. Vercel / GitHub Pages) to invite friends on other devices.";
      localHostTipEl.classList.remove("hidden");
    } else {
      localHostTipEl.classList.add("hidden");
    }
  }
}

function renderOnlineSlots() {
  onlineSlotsEl.innerHTML = "";
  const isHost = net.isHost;

  onlineSlots.forEach((slot, idx) => {
    const meta = COLOR_META[slot.color];
    const isMe = slot.peerId && slot.peerId === net.myPeerId;
    const card = document.createElement("div");
    card.className = `slot-card ${slot.mode === "off" ? "slot-off" : ""} ${isMe ? "slot-me" : ""}`;
    card.style.setProperty("--slot-color", meta.hex);

    let badgeText = "";
    if (slot.mode === "host") badgeText = "👑 Host";
    else if (slot.mode === "guest") badgeText = isMe ? "⭐ You" : "🌐 Friend";
    else if (slot.mode === "bot") badgeText = "🤖 AI Bot";
    else if (slot.mode === "open") badgeText = "⏳ Open";
    else badgeText = "⛔ Off";

    let controlHtml = `<span class="slot-badge">${badgeText}</span>`;
    if (isHost && slot.mode !== "host" && slot.mode !== "guest") {
      controlHtml = `
        <select class="online-slot-select" data-idx="${idx}">
          <option value="open" ${slot.mode === "open" ? "selected" : ""}>⏳ Open for Friend</option>
          <option value="bot" ${slot.mode === "bot" ? "selected" : ""}>🤖 Computer (AI)</option>
          <option value="off" ${slot.mode === "off" ? "selected" : ""}>⛔ Off</option>
        </select>
      `;
    } else if (!isHost && slot.mode === "open") {
      controlHtml = `<button type="button" class="pick-color-btn" data-color="${slot.color}">Pick Color</button>`;
    }

    card.innerHTML = `
      <div class="slot-top">
        <span class="color-swatch" style="background:${meta.hex}"></span>
        <span class="slot-color-name">${meta.name}</span>
        ${controlHtml}
      </div>
      <input
        type="text"
        class="online-name-edit"
        data-idx="${idx}"
        maxlength="14"
        value="${escapeHtml(slot.name)}"
        ${isMe ? "" : "disabled"}
      />
    `;
    onlineSlotsEl.appendChild(card);
  });

  if (isHost) {
    onlineSlotsEl.querySelectorAll(".online-slot-select").forEach((sel) => {
      sel.addEventListener("change", (e) => {
        const i = Number(e.target.dataset.idx);
        const val = e.target.value;
        onlineSlots[i].mode = val;
        if (val === "bot") onlineSlots[i].name = `${COLOR_META[onlineSlots[i].color].name} Bot`;
        else if (val === "open") onlineSlots[i].name = "Waiting for friend...";
        else onlineSlots[i].name = "Off";
        broadcastLobby();
        renderOnlineSlots();
      });
    });
  } else {
    onlineSlotsEl.querySelectorAll(".pick-color-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        net.sendToHost({
          type: "PLAYER_UPDATE",
          color: btn.dataset.color,
          name: onlineNameInput.value.trim() || "Friend",
        });
      });
    });
  }

  onlineSlotsEl.querySelectorAll(".online-name-edit").forEach((inp) => {
    inp.addEventListener("change", (e) => {
      const i = Number(e.target.dataset.idx);
      const newName = e.target.value.trim() || "Player";
      if (isHost) {
        onlineSlots[i].name = newName;
        broadcastLobby();
      } else {
        net.sendToHost({ type: "PLAYER_UPDATE", name: newName });
      }
    });
  });

  const readyCount = onlineSlots.filter((s) => s.mode === "host" || s.mode === "guest" || s.mode === "bot").length;
  if (isHost) {
    startOnlineBtn.textContent =
      readyCount < 2
        ? "Start Online Match (Need 1 more friend or AI Bot)"
        : `Start Online Match (${readyCount} Players Ready)`;
  }
}

startOnlineBtn.addEventListener("click", () => {
  if (!net.isHost) return;
  const active = onlineSlots.filter((s) => s.mode === "host" || s.mode === "guest" || s.mode === "bot");
  if (active.length < 2) {
    onlineErrorEl.textContent = "Need at least 2 players (friends or AI bots) to start.";
    return;
  }
  onlineErrorEl.textContent = "";
  lastPlayersConfig = active.map((s) => ({
    color: s.color,
    name: s.name,
    type: s.mode === "bot" ? "bot" : s.mode === "host" ? "human" : "online",
    peerId: s.peerId,
  }));
  lastTargetScore = Number(onlineTargetSelect.value);
  isOnlineMatch = true;
  gameState = createRpsState(lastPlayersConfig, lastTargetScore);
  net.broadcastPerPeer((peerId) => ({
    type: "GAME_START",
    state: sanitizeStateForPeer(gameState, peerId),
  }));
  enterGameView();
  renderGame();
});

leaveRoomBtn.addEventListener("click", () => {
  net.destroy();
  onlineEntryEl.classList.remove("hidden");
  onlineRoomLobbyEl.classList.add("hidden");
  onlineStatusEl.textContent = "";
  onlineErrorEl.textContent = "";
});

// Copy & Share
function copyText(text, btnEl, fallback) {
  navigator.clipboard?.writeText(text).then(() => {
    const orig = btnEl.textContent;
    btnEl.textContent = "✅ Copied!";
    setTimeout(() => (btnEl.textContent = orig), 1600);
  }).catch(() => {
    btnEl.textContent = fallback;
  });
}

copyCodeBtn.addEventListener("click", () => copyText(lobbyRoomCodeEl.textContent, copyCodeBtn, "📋 Copy"));
copyLinkBtn.addEventListener("click", () => copyText(lobbyInviteUrlEl.value, copyLinkBtn, "🔗 Copy Link"));
modalCopyLinkBtn.addEventListener("click", () => copyText(modalInviteUrlEl.value, modalCopyLinkBtn, "Copy"));

shareLinkBtn.addEventListener("click", async () => {
  const url = lobbyInviteUrlEl.value;
  const code = lobbyRoomCodeEl.textContent;
  if (navigator.share) {
    try {
      await navigator.share({
        title: "Join my RPS Arena match!",
        text: `Play Rock Paper Scissors with me! Room code: ${code}`,
        url,
      });
    } catch (_) {}
  } else {
    copyText(url, shareLinkBtn, "📤 Share");
  }
});

// --- Game Arena Rendering & Interaction ---
function enterGameView() {
  lobbyView.classList.add("hidden");
  gameView.classList.remove("hidden");
  winnerModal.classList.add("hidden");

  if (isOnlineMatch && net.roomCode) {
    gameRoomBadgeEl.classList.remove("hidden");
    gameRoomCodeEl.textContent = net.roomCode;
    inviteIngameBtn.classList.remove("hidden");
  } else {
    gameRoomBadgeEl.classList.add("hidden");
    inviteIngameBtn.classList.add("hidden");
  }
}

function getMyActivePlayerIndex() {
  if (!gameState || gameState.phase !== "PICKING") return -1;
  if (isOnlineMatch) {
    return gameState.players.findIndex((p) => p.peerId === net.myPeerId && !p.pick);
  }
  return gameState.localTurnIndex;
}

function renderGame() {
  if (!gameState) return;

  const targetText = gameState.targetScore > 0 ? ` • First to ${gameState.targetScore}` : "";
  roundPillEl.textContent = `Round ${gameState.round}${targetText}`;
  resultMessageEl.textContent = gameState.lastMessage;

  const isPicking = gameState.phase === "PICKING";
  const myIdx = getMyActivePlayerIndex();
  const canPick = isPicking && myIdx !== -1;

  // Render player arena cards
  arenaPlayersEl.innerHTML = "";
  gameState.players.forEach((p, idx) => {
    const meta = COLOR_META[p.color];
    const isMe = isOnlineMatch ? p.peerId === net.myPeerId : idx === myIdx;
    const isWinner = !isPicking && p.lastDelta > 0;

    let displayEmoji = "❔";
    let pickClass = "pick-display";
    if (isPicking) {
      if (p.pick === "LOCKED" || (p.pick && !isMe)) {
        displayEmoji = "🔒";
        pickClass += " locked";
      } else if (p.pick && isMe) {
        displayEmoji = CHOICES[p.pick].emoji;
        pickClass += " locked pop";
      }
    } else if (p.pick && CHOICES[p.pick]) {
      displayEmoji = CHOICES[p.pick].emoji;
      pickClass += " pop";
    }

    const roleTag = p.type === "bot" ? "AI" : isMe ? "YOU" : isOnlineMatch ? "ONLINE" : "LOCAL";
    const card = document.createElement("div");
    card.className = `arena-card ${isPicking && idx === myIdx ? "active-picker" : ""} ${isWinner ? "round-winner" : ""}`;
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

  // Toggle move buttons vs Next Round button
  choicesSectionEl.classList.toggle("hidden", !isPicking);
  choiceBtns.forEach((btn) => {
    btn.disabled = !canPick;
  });

  const showNextRound = gameState.phase === "REVEALED" && (!isOnlineMatch || net.isHost);
  nextRoundBarEl.classList.toggle("hidden", !showNextRound);
}

function handleChoice(choice) {
  if (!gameState || gameState.phase !== "PICKING") return;
  const myIdx = getMyActivePlayerIndex();
  if (myIdx === -1) return;

  sfx.pick();

  if (isOnlineMatch && !net.isHost) {
    gameState.players[myIdx].pick = choice;
    renderGame();
    net.sendToHost({ type: "ACTION_PICK", choice });
    return;
  }

  submitPlayerPick(gameState, myIdx, choice);
  if (isOnlineMatch && net.isHost) {
    broadcastGameState();
  }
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
  if (isOnlineMatch && !net.isHost) return;
  startNextRound(gameState);
  if (isOnlineMatch && net.isHost) {
    broadcastGameState();
  }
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
  inviteModal.classList.add("hidden");
  gameView.classList.add("hidden");
  lobbyView.classList.remove("hidden");
  if (isOnlineMatch) {
    net.destroy();
    onlineEntryEl.classList.remove("hidden");
    onlineRoomLobbyEl.classList.add("hidden");
  }
  isOnlineMatch = false;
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
  if (isOnlineMatch && !net.isHost) {
    winnerModal.classList.add("hidden");
    return;
  }
  gameState = createRpsState(lastPlayersConfig, lastTargetScore);
  winnerModal.classList.add("hidden");
  if (isOnlineMatch && net.isHost) {
    net.broadcastPerPeer((peerId) => ({
      type: "GAME_START",
      state: sanitizeStateForPeer(gameState, peerId),
    }));
  }
  renderGame();
});

inviteIngameBtn.addEventListener("click", () => {
  if (!net.roomCode) return;
  modalRoomCodeEl.textContent = net.roomCode;
  modalInviteUrlEl.value = getInviteUrl(net.roomCode);
  inviteModal.classList.remove("hidden");
});
closeInviteModalBtn.addEventListener("click", () => inviteModal.classList.add("hidden"));

document.querySelectorAll(".react-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const emoji = btn.dataset.emoji;
    const myPlayer = gameState?.players.find((p) => p.peerId === net.myPeerId)
      || gameState?.players[0];
    const senderName = myPlayer?.name || "Player";
    if (isOnlineMatch) {
      const msg = { type: "REACTION", name: senderName, emoji };
      if (net.isHost) net.broadcast(msg);
      else net.sendToHost(msg);
    }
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

const params = new URLSearchParams(window.location.search);
const inviteCode = params.get("room");
if (inviteCode) {
  document.querySelector('.mode-tab[data-mode="online"]')?.click();
  joinCodeInput.value = inviteCode.trim().toUpperCase();
  onlineNameInput.focus();
}
