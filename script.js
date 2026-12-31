const CHOICES = {
  rock: { label: "Rock", emoji: "✊" },
  paper: { label: "Paper", emoji: "✋" },
  scissors: { label: "Scissors", emoji: "✌️" },
};

// Maps each move to the move it defeats.
const BEATS = {
  rock: "scissors",
  paper: "rock",
  scissors: "paper",
};

const KEY_SHORTCUTS = {
  r: "rock",
  p: "paper",
  s: "scissors",
};

const state = {
  player: 0,
  computer: 0,
  ties: 0,
};

const playerScoreEl = document.getElementById("player-score");
const computerScoreEl = document.getElementById("computer-score");
const tieScoreEl = document.getElementById("tie-score");
const playerPickEl = document.getElementById("player-pick");
const computerPickEl = document.getElementById("computer-pick");
const resultMessageEl = document.getElementById("result-message");
const choiceButtons = document.querySelectorAll(".choice-btn");
const resetBtn = document.getElementById("reset-btn");

function getComputerChoice() {
  const keys = Object.keys(CHOICES);
  const randomIndex = Math.floor(Math.random() * keys.length);
  return keys[randomIndex];
}

function getRoundOutcome(playerChoice, computerChoice) {
  if (playerChoice === computerChoice) {
    return "tie";
  }
  return BEATS[playerChoice] === computerChoice ? "win" : "lose";
}

function triggerPopAnimation(element) {
  element.classList.remove("pop");
  // Force reflow so the animation replays on consecutive clicks.
  void element.offsetWidth;
  element.classList.add("pop");
}

function updateScoreboard() {
  playerScoreEl.textContent = state.player;
  computerScoreEl.textContent = state.computer;
  tieScoreEl.textContent = state.ties;
}

function renderRound(playerChoice, computerChoice, outcome) {
  playerPickEl.textContent = CHOICES[playerChoice].emoji;
  computerPickEl.textContent = CHOICES[computerChoice].emoji;
  triggerPopAnimation(playerPickEl);
  triggerPopAnimation(computerPickEl);

  resultMessageEl.className = `result-message ${outcome}`;

  if (outcome === "win") {
    resultMessageEl.textContent = `You win! ${CHOICES[playerChoice].label} beats ${CHOICES[computerChoice].label}.`;
  } else if (outcome === "lose") {
    resultMessageEl.textContent = `You lose! ${CHOICES[computerChoice].label} beats ${CHOICES[playerChoice].label}.`;
  } else {
    resultMessageEl.textContent = `It's a tie! Both picked ${CHOICES[playerChoice].label}.`;
  }
}

function playRound(playerChoice) {
  if (!CHOICES[playerChoice]) return;

  const computerChoice = getComputerChoice();
  const outcome = getRoundOutcome(playerChoice, computerChoice);

  if (outcome === "win") state.player += 1;
  else if (outcome === "lose") state.computer += 1;
  else state.ties += 1;

  updateScoreboard();
  renderRound(playerChoice, computerChoice, outcome);
}

function resetGame() {
  state.player = 0;
  state.computer = 0;
  state.ties = 0;

  updateScoreboard();
  playerPickEl.textContent = "❔";
  computerPickEl.textContent = "❔";
  resultMessageEl.className = "result-message";
  resultMessageEl.textContent = "Make your first move!";
}

choiceButtons.forEach((button) => {
  button.addEventListener("click", () => {
    playRound(button.dataset.choice);
  });
});

resetBtn.addEventListener("click", resetGame);

document.addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const choice = KEY_SHORTCUTS[event.key.toLowerCase()];
  if (choice) {
    playRound(choice);
  }
});
