/**
 * Rock Paper Scissors Arena Engine
 * Supports 2-4 players (Human, AI Bot, Online), color choices, target score,
 * secret move locking, and simultaneous round resolution.
 */

const CHOICES = {
  rock: { label: "Rock", emoji: "✊" },
  paper: { label: "Paper", emoji: "✋" },
  scissors: { label: "Scissors", emoji: "✌️" },
};

const BEATS = {
  rock: "scissors",
  paper: "rock",
  scissors: "paper",
};

const COLORS = ["red", "green", "yellow", "blue"];

const COLOR_META = {
  red: { name: "Red", hex: "#ef4444" },
  green: { name: "Green", hex: "#22c55e" },
  yellow: { name: "Yellow", hex: "#eab308" },
  blue: { name: "Blue", hex: "#3b82f6" },
};

function getRandomChoice() {
  const keys = Object.keys(CHOICES);
  return keys[Math.floor(Math.random() * keys.length)];
}

/**
 * Creates a fresh RPS match state.
 * playersConfig: [{ color, name, type: 'human'|'bot'|'online', peerId? }]
 * targetScore: number (3, 5, 10, or 0 for Endless)
 */
function createRpsState(playersConfig, targetScore = 5) {
  const players = playersConfig.map((p) => ({
    color: p.color,
    name: p.name.trim() || COLOR_META[p.color].name,
    type: p.type,
    peerId: p.peerId || null,
    score: 0,
    wins: 0,
    pick: null, // 'rock' | 'paper' | 'scissors' | null
    lastDelta: 0,
  }));

  const state = {
    players,
    targetScore: Number(targetScore) || 0,
    round: 1,
    phase: "PICKING", // 'PICKING' | 'REVEALED' | 'GAME_OVER'
    localTurnIndex: 0, // Used in local pass-and-play when 2+ local humans play
    lastMessage: "Choose Rock, Paper, or Scissors!",
    winners: [],
  };

  // Pre-pick for AI bots (hidden until reveal)
  assignBotPicks(state);
  advanceLocalTurnToNextHuman(state);
  return state;
}

function assignBotPicks(state) {
  state.players.forEach((p) => {
    if (p.type === "bot" && !p.pick) {
      p.pick = getRandomChoice();
    }
  });
}

function advanceLocalTurnToNextHuman(state) {
  const idx = state.players.findIndex((p) => p.type === "human" && !p.pick);
  state.localTurnIndex = idx;
}

/**
 * Records a player's pick. If all players have picked, resolves the round!
 */
function submitPlayerPick(state, playerIndex, choice) {
  if (state.phase !== "PICKING" || !CHOICES[choice]) return state;
  const player = state.players[playerIndex];
  if (!player || player.pick) return state;

  player.pick = choice;

  const allPicked = state.players.every((p) => Boolean(p.pick));
  if (allPicked) {
    resolveRound(state);
  } else {
    advanceLocalTurnToNextHuman(state);
    const nextLocal = state.localTurnIndex >= 0 ? state.players[state.localTurnIndex] : null;
    if (nextLocal) {
      state.lastMessage = `Pass device to ${nextLocal.name} to pick!`;
    } else {
      state.lastMessage = "Waiting for friends to lock in their moves...";
    }
  }
  return state;
}

/**
 * Resolves the round across all players (1v1 or 3-4 player battle).
 */
function resolveRound(state) {
  const n = state.players.length;
  state.players.forEach((p) => {
    p.lastDelta = 0;
  });

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      if (BEATS[state.players[i].pick] === state.players[j].pick) {
        state.players[i].lastDelta += 1;
      }
    }
  }

  state.players.forEach((p) => {
    p.score += p.lastDelta;
    if (p.lastDelta > 0) p.wins += 1;
  });

  // Determine round summary message
  const maxDelta = Math.max(...state.players.map((p) => p.lastDelta));
  if (maxDelta === 0) {
    state.lastMessage = `Round ${state.round}: It's a tie!`;
  } else {
    const roundWinners = state.players.filter((p) => p.lastDelta === maxDelta);
    if (roundWinners.length === 1) {
      const w = roundWinners[0];
      state.lastMessage = `Round ${state.round}: ${w.name} wins with ${CHOICES[w.pick].label} (+${w.lastDelta})!`;
    } else {
      const names = roundWinners.map((w) => w.name).join(" & ");
      state.lastMessage = `Round ${state.round}: ${names} lead (+${maxDelta})!`;
    }
  }

  // Check if targetScore reached
  if (state.targetScore > 0) {
    const reached = state.players.filter((p) => p.score >= state.targetScore);
    if (reached.length > 0) {
      const topScore = Math.max(...state.players.map((p) => p.score));
      const champions = state.players.filter((p) => p.score === topScore);
      state.phase = "GAME_OVER";
      state.winners = champions.map((c) => c.color);
      if (champions.length === 1) {
        state.lastMessage = `🏆 ${champions[0].name} wins the match (${topScore} pts)!`;
      } else {
        state.lastMessage = `🏆 Tie-breaker champions: ${champions.map((c) => c.name).join(" & ")} (${topScore} pts)!`;
      }
      return state;
    }
  }

  state.phase = "REVEALED";
  return state;
}

function startNextRound(state) {
  if (state.phase === "GAME_OVER") return state;
  state.round += 1;
  state.phase = "PICKING";
  state.players.forEach((p) => {
    p.pick = null;
    p.lastDelta = 0;
  });
  assignBotPicks(state);
  advanceLocalTurnToNextHuman(state);
  state.lastMessage = `Round ${state.round}: Choose Rock, Paper, or Scissors!`;
  return state;
}

/**
 * Returns a sanitized copy of state for broadcasting over the network
 * so unrevealed picks stay secret until phase === 'REVEALED' or 'GAME_OVER'.
 */
function sanitizeStateForPeer(state, recipientPeerId) {
  const revealAll = state.phase !== "PICKING";
  return {
    ...state,
    players: state.players.map((p) => {
      const isRecipient = recipientPeerId && p.peerId === recipientPeerId;
      return {
        ...p,
        pick: revealAll || isRecipient ? p.pick : p.pick ? "LOCKED" : null,
      };
    }),
  };
}
