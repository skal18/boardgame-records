const STORAGE_KEY = "board-game-match-notebook-v1";
const MIN_PLAYERS = 2;

const form = document.querySelector("#match-form");
const gameInput = form.elements.namedItem("game");
const dateInput = form.elements.namedItem("date");
const players = document.querySelector("#players");
const playerTemplate = document.querySelector("#player-template");
const addPlayerButton = document.querySelector("#add-player");
const formError = document.querySelector("#form-error");
const saveStatus = document.querySelector("#save-status");
const storageError = document.querySelector("#storage-error");
const historyStatus = document.querySelector("#history-status");
const historyTitle = document.querySelector("#history-title");
const emptyState = document.querySelector("#empty-state");
const historyList = document.querySelector("#history-list");
const matchCount = document.querySelector("#match-count");
const winRates = document.querySelector("#win-rates");
const winRateRows = document.querySelector("#win-rate-rows");
const percentFormat = new Intl.NumberFormat("ja-JP", {
  style: "percent",
  maximumFractionDigits: 1,
});

function today() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function showError(element, message = "") {
  element.textContent = message;
  element.hidden = !message;
}

function updatePlayerLabels() {
  const rows = Array.from(players.children);
  rows.forEach((row, index) => {
    const player = `参加者 ${index + 1}`;
    row.querySelector(".player-name").setAttribute("aria-label", `${player}の名前`);
    row.querySelector(".player-score").setAttribute("aria-label", `${player}の得点`);
    row.querySelector(".player-winner").setAttribute("aria-label", `${player}を勝者にする`);
    const remove = row.querySelector(".remove-player");
    remove.setAttribute("aria-label", `${player}を削除`);
    remove.hidden = rows.length <= MIN_PLAYERS;
  });
}

function addPlayer() {
  const row = playerTemplate.content.firstElementChild.cloneNode(true);
  row.querySelector(".remove-player").addEventListener("click", () => {
    const nextRow = row.nextElementSibling ?? row.previousElementSibling;
    row.remove();
    updatePlayerLabels();
    nextRow.querySelector(".player-name").focus();
  });
  players.append(row);
  updatePlayerLabels();
  return row.querySelector(".player-name");
}

function resetForm() {
  form.reset();
  dateInput.value = today();
  players.replaceChildren();
  for (let index = 0; index < MIN_PLAYERS; index += 1) {
    addPlayer();
  }
}

function readMatches() {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved === null ? [] : JSON.parse(saved);
}

function createResult(player) {
  const result = document.createElement("li");
  result.className = "result";
  const name = document.createElement("span");
  name.textContent = player.name;
  if (player.winner) {
    const winner = document.createElement("span");
    winner.className = "winner-tag";
    winner.textContent = "勝者";
    name.append(winner);
  }

  const score = document.createElement("span");
  score.className = "score";
  score.textContent = `${player.score} 点`;
  result.append(name, score);
  return result;
}

function createMatch(match, onDelete) {
  const item = document.createElement("li");
  item.className = "match";
  const date = document.createElement("time");
  date.dateTime = match.date;
  const [year, month, day] = match.date.split("-").map(Number);
  date.textContent = `${year}年${month}月${day}日`;
  const heading = document.createElement("h3");
  heading.textContent = match.game;

  const header = document.createElement("div");
  header.className = "match-heading";
  const details = document.createElement("div");
  details.append(date, heading);
  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "delete-match";
  deleteButton.textContent = "削除";
  deleteButton.setAttribute("aria-label", `${match.game}（${date.textContent}）の戦績を削除`);
  deleteButton.addEventListener("click", () => {
    if (window.confirm(`「${match.game}」（${date.textContent}）の戦績を削除しますか？`)) {
      onDelete();
    }
  });
  header.append(details, deleteButton);

  const results = document.createElement("ul");
  results.className = "results";
  results.append(...match.players.map(createResult));
  item.append(header, results);
  return item;
}

function calculateWinRates(matches) {
  const totals = new Map();
  for (const match of matches) {
    const participants = new Set(match.players.map((player) => player.name));
    const winners = new Set(match.players.filter((player) => player.winner).map((player) => player.name));
    for (const name of participants) {
      const total = totals.get(name) ?? { name, played: 0, wins: 0 };
      total.played += 1;
      total.wins += Number(winners.has(name));
      totals.set(name, total);
    }
  }

  return Array.from(totals.values(), (total) => ({
    ...total,
    rate: total.wins / total.played,
  })).sort((first, second) => second.rate - first.rate || first.name.localeCompare(second.name, "ja"));
}

function renderWinRates(matches) {
  const rows = calculateWinRates(matches).map(({ name, played, wins, rate }) => {
    const row = document.createElement("tr");
    const participant = document.createElement("th");
    participant.scope = "row";
    participant.textContent = name;
    row.append(participant);
    for (const value of [played, wins, percentFormat.format(rate)]) {
      const cell = document.createElement("td");
      cell.textContent = String(value);
      row.append(cell);
    }
    return row;
  });
  winRateRows.replaceChildren(...rows);
  winRates.hidden = rows.length === 0;
}

function renderMatches(matches) {
  const sorted = Array.from(matches.entries()).sort(([, first], [, second]) => {
    return second.date.localeCompare(first.date);
  });
  historyList.replaceChildren(...sorted.map(([index, match]) => {
    return createMatch(match, () => deleteMatch(index, matches));
  }));
  matchCount.textContent = `${matches.length} 件`;
  matchCount.hidden = false;
  emptyState.hidden = matches.length > 0;
  renderWinRates(matches);
  showError(storageError);
  historyStatus.textContent = "";
}

function deleteMatch(index, displayedMatches) {
  let matches;
  historyStatus.textContent = "";
  try {
    matches = readMatches();
    // The list is sorted for display. Use its original index only if storage still matches.
    if (JSON.stringify(matches) !== JSON.stringify(displayedMatches)) {
      renderMatches(matches);
      showError(storageError, "戦績一覧が更新されました。削除する戦績をもう一度選んでください。");
      historyTitle.focus();
      return;
    }
    matches.splice(index, 1);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(matches));
  } catch {
    showError(storageError, "戦績を削除できませんでした。ブラウザの保存設定を確認してください。");
    return;
  }
  renderMatches(matches);
  historyTitle.focus();
  historyStatus.textContent = "戦績を削除しました。";
}

function loadHistory() {
  try {
    renderMatches(readMatches());
  } catch {
    historyList.replaceChildren();
    emptyState.hidden = true;
    matchCount.hidden = true;
    renderWinRates([]);
    historyStatus.textContent = "";
    showError(storageError, "戦績を読み込めませんでした。ブラウザの保存設定を確認してください。");
  }
}

addPlayerButton.addEventListener("click", () => addPlayer().focus());

form.addEventListener("input", () => {
  showError(formError);
  saveStatus.textContent = "";
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  showError(formError);
  saveStatus.textContent = "";
  const game = gameInput.value.trim();
  if (!game) {
    showError(formError, "ゲーム名を入力してください。");
    gameInput.focus();
    return;
  }

  const names = Array.from(players.querySelectorAll(".player-name"));
  const emptyName = names.find((name) => !name.value.trim());
  if (emptyName) {
    showError(formError, "参加者の名前を入力してください。");
    emptyName.focus();
    return;
  }

  const results = Array.from(players.children, (row) => ({
    name: row.querySelector(".player-name").value.trim(),
    score: row.querySelector(".player-score").valueAsNumber,
    winner: row.querySelector(".player-winner").checked,
  }));
  if (!results.some((player) => player.winner)) {
    showError(formError, "勝者を1人以上選んでください。");
    players.querySelector(".player-winner").focus();
    return;
  }

  let matches;
  try {
    matches = readMatches();
    matches.unshift({ game, date: dateInput.value, players: results });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(matches));
  } catch {
    showError(formError, "戦績を保存できませんでした。ブラウザの保存設定や空き容量を確認してください。");
    return;
  }

  renderMatches(matches);
  resetForm();
  saveStatus.textContent = "戦績を保存しました。";
  gameInput.focus();
});

window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY || event.key === null) {
    loadHistory();
  }
});

resetForm();
loadHistory();
