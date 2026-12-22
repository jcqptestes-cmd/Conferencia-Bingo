(() => {
  "use strict";

  const MAX_CARDS = 6;
  const VALID_BALL_COUNTS = [30, 45, 50, 60, 65, 75, 90];
  const STORAGE_KEY = "bingo_conferencia_cartela_v2";

  // ===================== ESTADO DA APLICAÇÃO =====================
  const state = {
    activeTab: "manual", // "manual" | "file"
    manualCount: 2,
    manualMaxBalls: 90,
    manualRows: 3,
    manualCols: 5,
    manualCards: [], // [{ title, grid: string[][] }]

    fileData: null, // { filename, isBuiltinModel, hasNcartela, maxBalls, seriesOrder, bySerie, allCards, byNcartelaNum, rows, cols }
    activeBuiltinKey: null,
    currentSerie: null,
    highlightedCardUid: null,
    selectedFileCards: [], // [{ uid, serie, cartela, ncartela, ncartelaNum, title, rows, cols, grid }]

    // Estado da conferência ao vivo
    playCards: [], // [{ id, title, subtitle, rows, cols, grid: string[][], lit: boolean[][] }]
    playMaxBalls: 90,
    calledBalls: [], // number[]
    autoCloseBallBoard: false,
    undoStack: [],
    soundEnabled: true,
    inPlay: false
  };

  // ===================== DOM REFS =====================
  const el = {
    setupScreen: document.getElementById("setupScreen"),
    playScreen: document.getElementById("playScreen"),
    btnResumePlay: document.getElementById("btnResumePlay"),
    btnAppleHelp: document.getElementById("btnAppleHelp"),
    installModal: document.getElementById("installModal"),
    btnCloseModal: document.getElementById("btnCloseModal"),

    tabManual: document.getElementById("tabManual"),
    tabFile: document.getElementById("tabFile"),
    panelManual: document.getElementById("panelManual"),
    panelFile: document.getElementById("panelFile"),

    manualCountGroup: document.getElementById("manualCountGroup"),
    manualMaxBallsGroup: document.getElementById("manualMaxBallsGroup"),
    hintMaxBalls: document.getElementById("hintMaxBalls"),
    manualRowsInput: document.getElementById("manualRowsInput"),
    manualColsInput: document.getElementById("manualColsInput"),
    btnRowsDec: document.getElementById("btnRowsDec"),
    btnRowsInc: document.getElementById("btnRowsInc"),
    btnColsDec: document.getElementById("btnColsDec"),
    btnColsInc: document.getElementById("btnColsInc"),
    btnFillExample: document.getElementById("btnFillExample"),
    btnClearManual: document.getElementById("btnClearManual"),
    manualEditorGrid: document.getElementById("manualEditorGrid"),
    manualValidationMsg: document.getElementById("manualValidationMsg"),
    btnStartManual: document.getElementById("btnStartManual"),

    builtinModelsGroup: document.getElementById("builtinModelsGroup"),
    dropZone: document.getElementById("dropZone"),
    fileInput: document.getElementById("fileInput"),
    btnPickFile: document.getElementById("btnPickFile"),
    fileLoadedArea: document.getElementById("fileLoadedArea"),
    fileNameLabel: document.getElementById("fileNameLabel"),
    fileStatsLabel: document.getElementById("fileStatsLabel"),
    serieSelect: document.getElementById("serieSelect"),
    btnPrevSerie: document.getElementById("btnPrevSerie"),
    btnNextSerie: document.getElementById("btnNextSerie"),
    serieJumpInput: document.getElementById("serieJumpInput"),
    btnSerieJump: document.getElementById("btnSerieJump"),
    btnSelectAllSerie: document.getElementById("btnSelectAllSerie"),
    ncartelaSearchBox: document.getElementById("ncartelaSearchBox"),
    cardNumStartInput: document.getElementById("cardNumStartInput"),
    cardNumEndInput: document.getElementById("cardNumEndInput"),
    btnSearchCardsRange: document.getElementById("btnSearchCardsRange"),
    serieHeading: document.getElementById("serieHeading"),
    serieCardsList: document.getElementById("serieCardsList"),
    selectedCountBadge: document.getElementById("selectedCountBadge"),
    selectedChips: document.getElementById("selectedChips"),
    btnClearSelected: document.getElementById("btnClearSelected"),
    btnStartFile: document.getElementById("btnStartFile"),

    btnBackSetup: document.getElementById("btnBackSetup"),
    metricCards: document.getElementById("metricCards"),
    metricMarked: document.getElementById("metricMarked"),
    metricLines: document.getElementById("metricLines"),
    metricBingo: document.getElementById("metricBingo"),
    callBallInput: document.getElementById("callBallInput"),
    btnCallBall: document.getElementById("btnCallBall"),
    btnOpenBallBoard: document.getElementById("btnOpenBallBoard"),
    btnUndo: document.getElementById("btnUndo"),
    btnResetMarks: document.getElementById("btnResetMarks"),
    btnToggleSound: document.getElementById("btnToggleSound"),
    btnFullscreen: document.getElementById("btnFullscreen"),
    cardsBoard: document.getElementById("cardsBoard"),

    ballBoardModal: document.getElementById("ballBoardModal"),
    ballBoardTitle: document.getElementById("ballBoardTitle"),
    btnCloseBallBoard: document.getElementById("btnCloseBallBoard"),
    chkAutoCloseBallBoard: document.getElementById("chkAutoCloseBallBoard"),
    ballBoardStatus: document.getElementById("ballBoardStatus"),
    ballBoardGrid: document.getElementById("ballBoardGrid"),

    toastContainer: document.getElementById("toastContainer")
  };

  // ===================== ÁUDIO WEBAUDIO =====================
  let audioCtx = null;
  function getAudioCtx() {
    if (!state.soundEnabled) return null;
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
      }
      if (audioCtx && audioCtx.state === "suspended") {
        audioCtx.resume();
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playTone(freq, duration, type = "sine", vol = 0.09, delay = 0) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // ignora erro de áudio
    }
  }

  function soundLit() {
    playTone(660, 0.09, "triangle", 0.08, 0);
    playTone(880, 0.1, "sine", 0.06, 0.04);
  }

  function soundUnlit() {
    playTone(340, 0.08, "sine", 0.05, 0);
  }

  function soundLine() {
    playTone(523.25, 0.14, "triangle", 0.1, 0);
    playTone(659.25, 0.14, "triangle", 0.1, 0.08);
    playTone(783.99, 0.22, "triangle", 0.11, 0.16);
  }

  function soundBingo() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => playTone(f, 0.26, "triangle", 0.12, i * 0.09));
  }

  function vibrate(ms) {
    try {
      if (navigator.vibrate) navigator.vibrate(ms);
    } catch {
      // ignora
    }
  }

  // ===================== TOASTS =====================
  function showToast(msg, variant = "default") {
    const t = document.createElement("div");
    t.className = "toast" + (variant === "success" ? " toast-success" : variant === "bingo" ? " toast-bingo" : "");
    t.textContent = msg;
    el.toastContainer.appendChild(t);
    setTimeout(() => {
      t.style.opacity = "0";
      t.style.transform = "translateY(8px)";
      t.style.transition = "all 0.2s ease";
      setTimeout(() => t.remove(), 220);
    }, variant === "bingo" ? 3400 : 2200);
  }

  // ===================== UTILITÁRIOS =====================
  function clampInt(val, min, max, fallback) {
    const n = parseInt(val, 10);
    if (Number.isNaN(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function normalizeBallCount(val, fallback = 90) {
    const n = parseInt(val, 10);
    if (VALID_BALL_COUNTS.includes(n)) return n;
    if (!Number.isNaN(n) && n > 0) {
      const found = VALID_BALL_COUNTS.find((b) => b >= n);
      return found || 90;
    }
    return fallback;
  }

  function formatNumDisplay(raw) {
    const s = String(raw ?? "").trim();
    if (!s) return "";
    if (/^\d+$/.test(s)) {
      const n = parseInt(s, 10);
      return n < 10 ? "0" + n : String(n);
    }
    return s;
  }

  function parseBallInt(raw) {
    const s = String(raw ?? "").replace(/[^\d]/g, "");
    if (!s) return null;
    const n = parseInt(s, 10);
    return Number.isNaN(n) ? null : n;
  }

  function saveState() {
    try {
      const snapshot = {
        activeTab: state.activeTab,
        manualCount: state.manualCount,
        manualMaxBalls: state.manualMaxBalls,
        manualRows: state.manualRows,
        manualCols: state.manualCols,
        manualCards: state.manualCards,
        playCards: state.playCards,
        playMaxBalls: state.playMaxBalls,
        calledBalls: state.calledBalls,
        autoCloseBallBoard: state.autoCloseBallBoard,
        soundEnabled: state.soundEnabled,
        inPlay: state.inPlay
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // ignora erro de quota
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (data && typeof data === "object") {
        state.activeTab = data.activeTab === "file" ? "file" : "manual";
        state.manualCount = clampInt(data.manualCount, 1, MAX_CARDS, 2);
        state.manualMaxBalls = normalizeBallCount(data.manualMaxBalls, 90);
        state.manualRows = clampInt(data.manualRows, 1, 6, 3);
        state.manualCols = clampInt(data.manualCols, 1, 9, 5);
        if (Array.isArray(data.manualCards)) state.manualCards = data.manualCards;
        if (Array.isArray(data.playCards)) state.playCards = data.playCards;
        state.playMaxBalls = normalizeBallCount(data.playMaxBalls, 90);
        if (Array.isArray(data.calledBalls)) {
          state.calledBalls = data.calledBalls.map((n) => parseInt(n, 10)).filter((n) => !Number.isNaN(n) && n > 0);
        }
        if (typeof data.autoCloseBallBoard === "boolean") state.autoCloseBallBoard = data.autoCloseBallBoard;
        if (typeof data.soundEnabled === "boolean") state.soundEnabled = data.soundEnabled;
        state.inPlay = Boolean(data.inPlay && state.playCards.length > 0);
        return true;
      }
    } catch {
      // ignora
    }
    return false;
  }

  // ===================== EDITOR MANUAL =====================
  function ensureManualShape() {
    while (state.manualCards.length < MAX_CARDS) {
      const idx = state.manualCards.length + 1;
      state.manualCards.push({
        title: `Cartela ${idx}`,
        grid: []
      });
    }
    for (let i = 0; i < MAX_CARDS; i += 1) {
      const card = state.manualCards[i];
      if (!card.title) card.title = `Cartela ${i + 1}`;
      const newGrid = [];
      for (let r = 0; r < state.manualRows; r += 1) {
        const oldRow = Array.isArray(card.grid[r]) ? card.grid[r] : [];
        const row = [];
        for (let c = 0; c < state.manualCols; c += 1) {
          row.push(typeof oldRow[c] === "string" ? oldRow[c] : "");
        }
        newGrid.push(row);
      }
      card.grid = newGrid;
    }
  }

  function updateManualControlsUI() {
    el.manualRowsInput.value = String(state.manualRows);
    el.manualColsInput.value = String(state.manualCols);
    if (el.hintMaxBalls) el.hintMaxBalls.textContent = String(state.manualMaxBalls);

    el.manualCountGroup.querySelectorAll(".pill-btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.count) === state.manualCount);
    });

    el.manualMaxBallsGroup.querySelectorAll(".ball-limit-btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.balls) === state.manualMaxBalls);
    });

    document.querySelectorAll(".preset-btn").forEach((btn) => {
      const r = Number(btn.dataset.rows);
      const c = Number(btn.dataset.cols);
      btn.classList.toggle("active", r === state.manualRows && c === state.manualCols);
    });
  }

  function renderManualEditor() {
    ensureManualShape();
    updateManualControlsUI();
    el.manualEditorGrid.innerHTML = "";

    for (let idx = 0; idx < state.manualCount; idx += 1) {
      const cardData = state.manualCards[idx];
      const cardEl = document.createElement("div");
      cardEl.className = "editor-card";

      const head = document.createElement("div");
      head.className = "editor-card-head";

      const titleInput = document.createElement("input");
      titleInput.type = "text";
      titleInput.className = "editor-title-input";
      titleInput.maxLength = 24;
      titleInput.value = cardData.title || `Cartela ${idx + 1}`;
      titleInput.placeholder = `Cartela ${idx + 1}`;
      titleInput.addEventListener("input", () => {
        cardData.title = titleInput.value;
        saveState();
      });

      const meta = document.createElement("div");
      meta.className = "editor-card-meta";

      const countSpan = document.createElement("span");
      countSpan.className = "editor-fill-count";

      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "editor-clear-one";
      clearBtn.textContent = "Limpar";
      clearBtn.addEventListener("click", () => {
        for (let r = 0; r < state.manualRows; r += 1) {
          for (let c = 0; c < state.manualCols; c += 1) {
            cardData.grid[r][c] = "";
          }
        }
        renderManualEditor();
        saveState();
      });

      meta.append(countSpan, clearBtn);
      head.append(titleInput, meta);

      const cellsWrap = document.createElement("div");
      cellsWrap.className = "editor-cells";
      cellsWrap.style.gridTemplateColumns = `repeat(${state.manualCols}, minmax(0, 1fr))`;

      for (let r = 0; r < state.manualRows; r += 1) {
        for (let c = 0; c < state.manualCols; c += 1) {
          const inp = document.createElement("input");
          inp.type = "text";
          inp.inputMode = "numeric";
          inp.maxLength = 3;
          inp.className = "cell-input";
          inp.placeholder = "•";
          inp.value = cardData.grid[r][c] || "";
          inp.dataset.card = String(idx);
          inp.dataset.r = String(r);
          inp.dataset.c = String(c);

          inp.addEventListener("input", () => {
            const clean = inp.value.replace(/[^\d]/g, "").slice(0, 3);
            if (inp.value !== clean) inp.value = clean;
            cardData.grid[r][c] = clean;
            const status = refreshManualValidation();
            saveState();

            // Avanço automático ao digitar 2 dígitos válidos dentro do limite e sem repetir
            if (clean.length === 2) {
              const num = Number(clean);
              if (num >= 10 && num <= state.manualMaxBalls && !inp.classList.contains("dup") && !status.outOfRangeFound) {
                focusNextManualCell(idx, r, c, 1);
              }
            }
          });

          inp.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter" || ev.key === " ") {
              ev.preventDefault();
              focusNextManualCell(idx, r, c, 1);
            } else if (ev.key === "Backspace" && !inp.value) {
              ev.preventDefault();
              focusNextManualCell(idx, r, c, -1);
            } else if (ev.key === "ArrowRight") {
              focusNextManualCell(idx, r, c, 1);
            } else if (ev.key === "ArrowLeft") {
              focusNextManualCell(idx, r, c, -1);
            } else if (ev.key === "ArrowDown") {
              const target = cellsWrap.querySelector(`input[data-r="${r + 1}"][data-c="${c}"]`);
              if (target) target.focus();
            } else if (ev.key === "ArrowUp") {
              const target = cellsWrap.querySelector(`input[data-r="${r - 1}"][data-c="${c}"]`);
              if (target) target.focus();
            }
          });

          inp.addEventListener("focus", () => inp.select());
          cellsWrap.appendChild(inp);
        }
      }

      cardEl.append(head, cellsWrap);
      el.manualEditorGrid.appendChild(cardEl);
    }

    refreshManualValidation();
  }

  function focusNextManualCell(cardIdx, r, c, dir) {
    const allInputs = Array.from(el.manualEditorGrid.querySelectorAll(".cell-input"));
    const cur = el.manualEditorGrid.querySelector(
      `.cell-input[data-card="${cardIdx}"][data-r="${r}"][data-c="${c}"]`
    );
    const pos = allInputs.indexOf(cur);
    if (pos < 0) return;
    const next = allInputs[pos + dir];
    if (next) {
      next.focus();
      next.select();
    }
  }

  function refreshManualValidation() {
    const totalPerCard = state.manualRows * state.manualCols;
    const maxBalls = state.manualMaxBalls;
    let dupFound = false;
    let outOfRangeFound = false;
    let outOfRangeSample = null;
    let emptyCards = 0;

    const cardEls = el.manualEditorGrid.querySelectorAll(".editor-card");
    cardEls.forEach((cardEl, idx) => {
      const cardData = state.manualCards[idx];
      const counts = new Map();
      let filled = 0;
      for (let r = 0; r < state.manualRows; r += 1) {
        for (let c = 0; c < state.manualCols; c += 1) {
          const v = (cardData.grid[r][c] || "").trim();
          if (v) {
            filled += 1;
            const num = parseInt(v, 10);
            const norm = String(num);
            counts.set(norm, (counts.get(norm) || 0) + 1);
          }
        }
      }
      if (filled < totalPerCard) emptyCards += 1;
      const fillLabel = cardEl.querySelector(".editor-fill-count");
      if (fillLabel) fillLabel.textContent = `${filled}/${totalPerCard}`;

      cardEl.querySelectorAll(".cell-input").forEach((inp) => {
        const v = inp.value.trim();
        inp.classList.toggle("filled", Boolean(v));
        const num = v ? parseInt(v, 10) : null;
        const isOut = Boolean(v && (Number.isNaN(num) || num < 1 || num > maxBalls));
        const isDup = Boolean(v && !Number.isNaN(num) && counts.get(String(num)) > 1);
        inp.classList.toggle("out-of-range", isOut);
        inp.classList.toggle("dup", isDup);
        if (isOut) {
          outOfRangeFound = true;
          if (outOfRangeSample === null) outOfRangeSample = num;
        }
        if (isDup) dupFound = true;
      });
    });

    if (totalPerCard > maxBalls) {
      el.manualValidationMsg.textContent = `⚠️ Grade ${state.manualRows}×${state.manualCols} (${totalPerCard} números) passa do limite de ${maxBalls} bolas.`;
    } else if (outOfRangeFound) {
      el.manualValidationMsg.textContent = `⚠️ Número ${outOfRangeSample} fora do limite permitido (1 a ${maxBalls} bolas)!`;
    } else if (dupFound) {
      el.manualValidationMsg.textContent = "⚠️ Há números repetidos dentro da mesma cartela (destacados em vermelho).";
    } else if (emptyCards > 0) {
      el.manualValidationMsg.textContent = `Preencha de 1 a ${maxBalls} bolas (${state.manualRows}×${state.manualCols}) sem repetir.`;
    } else {
      el.manualValidationMsg.textContent = `✅ Cartelas válidas (1 a ${maxBalls} bolas) e prontas para iniciar!`;
    }

    return { dupFound, outOfRangeFound, emptyCards };
  }

  function fillExampleManual() {
    ensureManualShape();
    const totalPerCard = state.manualRows * state.manualCols;
    const maxBall = state.manualMaxBalls;
    if (totalPerCard > maxBall) {
      showToast(`Grade ${state.manualRows}×${state.manualCols} precisa de ${totalPerCard} bolas, mas o limite está em ${maxBall}!`);
      return;
    }

    const step = Math.max(1, Math.floor(maxBall / state.manualCols));
    for (let idx = 0; idx < state.manualCount; idx += 1) {
      const used = new Set();
      const cols = [];
      for (let c = 0; c < state.manualCols; c += 1) {
        const lo = c * step + 1;
        const hi = c === state.manualCols - 1 ? maxBall : Math.min(maxBall, (c + 1) * step);
        const pool = [];
        for (let n = lo; n <= hi; n += 1) {
          if (!used.has(n)) pool.push(n);
        }
        if (pool.length < state.manualRows) {
          for (let n = 1; n <= maxBall; n += 1) {
            if (!used.has(n) && !pool.includes(n)) pool.push(n);
          }
        }
        for (let i = pool.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const picked = pool.slice(0, state.manualRows).sort((a, b) => a - b);
        picked.forEach((n) => used.add(n));
        cols.push(picked);
      }

      for (let r = 0; r < state.manualRows; r += 1) {
        for (let c = 0; c < state.manualCols; c += 1) {
          const num = cols[c][r];
          state.manualCards[idx].grid[r][c] = num < 10 ? "0" + num : String(num);
        }
      }
    }
    renderManualEditor();
    saveState();
    showToast(`Cartelas de exemplo (1 a ${maxBall} bolas) preenchidas!`, "success");
  }

  function startFromManual() {
    ensureManualShape();
    const totalPerCard = state.manualRows * state.manualCols;
    const maxBall = state.manualMaxBalls;
    if (totalPerCard > maxBall) {
      showToast(`Grade ${state.manualRows}×${state.manualCols} (${totalPerCard} números) excede o limite de ${maxBall} bolas.`);
      return;
    }

    const prepared = [];
    for (let idx = 0; idx < state.manualCount; idx += 1) {
      const src = state.manualCards[idx];
      const cardTitle = (src.title || `Cartela ${idx + 1}`).trim();
      let hasAny = false;
      const cleanGrid = [];
      const seen = new Set();

      for (let r = 0; r < state.manualRows; r += 1) {
        const row = [];
        for (let c = 0; c < state.manualCols; c += 1) {
          const v = (src.grid[r][c] || "").trim();
          if (v) hasAny = true;
          row.push(v ? formatNumDisplay(v) : "");
        }
        cleanGrid.push(row);
      }
      if (!hasAny) continue;

      const missing = cleanGrid.some((row) => row.some((v) => !v));
      if (missing) {
        showToast(`Complete todos os números da ${cardTitle} antes de iniciar.`);
        return;
      }

      for (let r = 0; r < state.manualRows; r += 1) {
        for (let c = 0; c < state.manualCols; c += 1) {
          const num = parseInt(cleanGrid[r][c], 10);
          if (Number.isNaN(num) || num < 1 || num > maxBall) {
            showToast(`${cardTitle}: o número "${cleanGrid[r][c]}" está fora do limite de 1 a ${maxBall} bolas.`);
            return;
          }
          if (seen.has(num)) {
            showToast(`${cardTitle}: o número ${formatNumDisplay(num)} está repetido na cartela!`);
            return;
          }
          seen.add(num);
        }
      }

      prepared.push({
        id: `manual-${idx + 1}`,
        title: cardTitle,
        subtitle: `${state.manualRows}×${state.manualCols}`,
        rows: state.manualRows,
        cols: state.manualCols,
        grid: cleanGrid,
        lit: cleanGrid.map((row) => row.map(() => false))
      });
    }

    if (prepared.length === 0) {
      showToast("Digite os números de pelo menos 1 cartela (ou clique em Preencher Exemplo).");
      return;
    }

    startPlaySession(prepared, maxBall);
  }

  // ===================== PARSER XLSX / CSV / TXT =====================
  function colRefToIndex(ref) {
    const letters = (ref || "").replace(/[^A-Za-z]/g, "").toUpperCase();
    let idx = 0;
    for (let i = 0; i < letters.length; i += 1) {
      idx = idx * 26 + (letters.charCodeAt(i) - 64);
    }
    return Math.max(0, idx - 1);
  }

  async function readZipEntriesText(arrayBuffer, wantedNamesFn) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);

    let eocdOffset = -1;
    const minOff = Math.max(0, bytes.length - 65558);
    for (let i = bytes.length - 22; i >= minOff; i -= 1) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset < 0) {
      throw new Error("Arquivo .xlsx inválido (cabeçalho ZIP não encontrado).");
    }

    const cdCount = view.getUint16(eocdOffset + 10, true);
    let ptr = view.getUint32(eocdOffset + 16, true);
    const decoder = new TextDecoder("utf-8");
    const entries = {};

    for (let idx = 0; idx < cdCount && ptr + 46 <= bytes.length; idx += 1) {
      if (view.getUint32(ptr, true) !== 0x02014b50) break;
      const method = view.getUint16(ptr + 10, true);
      const compSize = view.getUint32(ptr + 20, true);
      const nameLen = view.getUint16(ptr + 28, true);
      const extraLen = view.getUint16(ptr + 30, true);
      const commentLen = view.getUint16(ptr + 32, true);
      const localOff = view.getUint32(ptr + 42, true);
      const fileName = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
      ptr += 46 + nameLen + extraLen + commentLen;

      if (!wantedNamesFn(fileName)) continue;
      if (localOff + 30 > bytes.length || view.getUint32(localOff, true) !== 0x04034b50) continue;
      const lNameLen = view.getUint16(localOff + 26, true);
      const lExtraLen = view.getUint16(localOff + 28, true);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      const rawSlice = bytes.subarray(dataStart, dataStart + compSize);

      if (method === 0) {
        entries[fileName] = decoder.decode(rawSlice);
      } else if (method === 8) {
        if (typeof DecompressionStream === "undefined") {
          throw new Error("Seu navegador não suporta descompressão nativa de .xlsx; use os modelos prontos ou .csv.");
        }
        const ds = new DecompressionStream("deflate-raw");
        const stream = new Blob([rawSlice]).stream().pipeThrough(ds);
        entries[fileName] = await new Response(stream).text();
      }
    }
    return entries;
  }

  async function parseXlsxRows(arrayBuffer) {
    const entries = await readZipEntriesText(
      arrayBuffer,
      (name) =>
        name === "xl/sharedStrings.xml" ||
        name === "xl/workbook.xml" ||
        name === "xl/_rels/workbook.xml.rels" ||
        name.startsWith("xl/worksheets/sheet")
    );

    const parser = new DOMParser();
    const sharedStrings = [];
    if (entries["xl/sharedStrings.xml"]) {
      const ssDoc = parser.parseFromString(entries["xl/sharedStrings.xml"], "application/xml");
      const sis = ssDoc.getElementsByTagName("si");
      for (let i = 0; i < sis.length; i += 1) {
        const ts = sis[i].getElementsByTagName("t");
        let txt = "";
        for (let j = 0; j < ts.length; j += 1) {
          txt += ts[j].textContent || "";
        }
        sharedStrings.push(txt);
      }
    }

    let sheetPath = "xl/worksheets/sheet1.xml";
    if (entries["xl/workbook.xml"] && entries["xl/_rels/workbook.xml.rels"]) {
      const wbDoc = parser.parseFromString(entries["xl/workbook.xml"], "application/xml");
      const relDoc = parser.parseFromString(entries["xl/_rels/workbook.xml.rels"], "application/xml");
      const firstSheet = wbDoc.getElementsByTagName("sheet")[0];
      const relId =
        firstSheet &&
        (firstSheet.getAttribute("r:id") ||
          firstSheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id"));
      if (relId) {
        const rels = relDoc.getElementsByTagName("Relationship");
        for (let i = 0; i < rels.length; i += 1) {
          if (rels[i].getAttribute("Id") === relId) {
            const target = (rels[i].getAttribute("Target") || "").replace(/^\/+/, "");
            const candidate = target.startsWith("xl/") ? target : `xl/${target}`;
            if (entries[candidate]) sheetPath = candidate;
            break;
          }
        }
      }
    }

    if (!entries[sheetPath]) {
      const firstFound = Object.keys(entries)
        .filter((k) => k.startsWith("xl/worksheets/sheet") && k.endsWith(".xml"))
        .sort()[0];
      if (!firstFound) throw new Error("Nenhuma planilha encontrada no arquivo .xlsx.");
      sheetPath = firstFound;
    }

    const sheetDoc = parser.parseFromString(entries[sheetPath], "application/xml");
    const rowNodes = sheetDoc.getElementsByTagName("row");
    const rows = [];
    for (let r = 0; r < rowNodes.length; r += 1) {
      const cells = rowNodes[r].getElementsByTagName("c");
      const rowArr = [];
      let nextFallbackCol = 0;
      for (let c = 0; c < cells.length; c += 1) {
        const cellNode = cells[c];
        const refAttr = cellNode.getAttribute("r");
        const colIdx = refAttr ? colRefToIndex(refAttr) : nextFallbackCol;
        nextFallbackCol = colIdx + 1;
        while (rowArr.length <= colIdx) rowArr.push("");

        const cellType = cellNode.getAttribute("t") || "";
        let val = "";
        if (cellType === "s") {
          const vNode = cellNode.getElementsByTagName("v")[0];
          const ssIdx = vNode ? parseInt(vNode.textContent || "", 10) : -1;
          val = ssIdx >= 0 && ssIdx < sharedStrings.length ? sharedStrings[ssIdx] : "";
        } else if (cellType === "inlineStr") {
          const tNodes = cellNode.getElementsByTagName("t");
          for (let t = 0; t < tNodes.length; t += 1) val += tNodes[t].textContent || "";
        } else {
          const vNode = cellNode.getElementsByTagName("v")[0];
          val = vNode ? vNode.textContent || "" : "";
        }
        rowArr[colIdx] = val.trim();
      }
      if (rowArr.some((x) => x !== "")) rows.push(rowArr);
    }
    return rows;
  }

  function parseCsvRows(text) {
    const clean = text.replace(/^\uFEFF/, "");
    const lines = clean.split(/\r?\n/).filter((l) => l.trim() !== "");
    if (!lines.length) return [];
    const first = lines[0];
    const delim = first.includes("\t") ? "\t" : first.includes(";") ? ";" : ",";
    return lines.map((line) => {
      const cells = [];
      let cur = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === delim && !inQuotes) {
          cells.push(cur.trim());
          cur = "";
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    });
  }

  function extractNumbersFromSeqString(str) {
    return String(str || "")
      .trim()
      .split(/[\s,;\-|/]+/)
      .map((s) => s.trim())
      .filter((s) => /^\d+$/.test(s))
      .map((s) => formatNumDisplay(s));
  }

  function buildStructuredCardsFromRows(rows, filename, opts = {}) {
    if (!rows || rows.length < 2) {
      throw new Error("A planilha não possui linhas suficientes.");
    }

    const header = rows[0].map((h) => String(h || "").trim().toUpperCase());
    const idxSerie = header.findIndex((h) => h === "SERIE" || h === "SÉRIE");
    const idxCartela = header.findIndex((h) => h === "CARTELA" || h === "ORDEM");
    const idxNcartela = header.findIndex((h) => h === "NCARTELA" || h === "NUMERO" || h === "NUM_CARTELA");

    let seqCols = [];
    header.forEach((h, i) => {
      if (/^SEQ\d+$/i.test(h) || /^LINHA\d+$/i.test(h)) {
        seqCols.push(i);
      }
    });

    if (seqCols.length === 0) {
      const sampleRow = rows[1] || [];
      for (let i = 0; i < sampleRow.length; i += 1) {
        if (i === idxSerie || i === idxCartela || i === idxNcartela) continue;
        const nums = extractNumbersFromSeqString(sampleRow[i]);
        if (nums.length >= 2) seqCols.push(i);
      }
    }

    const bySerie = new Map();
    const seriesOrder = [];
    const allCards = [];
    const byNcartelaNum = new Map();
    let maxNumFound = 0;

    function registerCard(serieVal, cartelaVal, ncartelaVal, grid, rowIdx) {
      let cols = 0;
      for (let g = 0; g < grid.length; g += 1) {
        if (grid[g].length > cols) cols = grid[g].length;
        for (let k = 0; k < grid[g].length; k += 1) {
          const n = parseInt(grid[g][k], 10);
          if (!Number.isNaN(n) && n > maxNumFound) maxNumFound = n;
        }
      }
      const ncartelaNum = /^\d+$/.test(ncartelaVal) ? parseInt(ncartelaVal, 10) : null;
      const cardObj = {
        uid: `${serieVal}__${cartelaVal}__${ncartelaVal || rowIdx}`,
        serie: serieVal,
        cartela: cartelaVal,
        ncartela: ncartelaVal,
        ncartelaNum,
        title: ncartelaVal ? `Série ${serieVal} • Nº ${ncartelaVal}` : `Série ${serieVal} • Cartela ${cartelaVal}`,
        rows: grid.length,
        cols,
        grid
      };

      if (!bySerie.has(serieVal)) {
        bySerie.set(serieVal, []);
        seriesOrder.push(serieVal);
      }
      bySerie.get(serieVal).push(cardObj);
      allCards.push(cardObj);
      if (ncartelaNum !== null && !byNcartelaNum.has(ncartelaNum)) {
        byNcartelaNum.set(ncartelaNum, cardObj);
      }
    }

    if (seqCols.length > 0) {
      for (let r = 1; r < rows.length; r += 1) {
        const row = rows[r];
        const grid = seqCols
          .map((ci) => extractNumbersFromSeqString(row[ci] || ""))
          .filter((arr) => arr.length > 0);
        if (grid.length === 0) continue;

        const serieVal = idxSerie >= 0 && row[idxSerie] ? String(row[idxSerie]).trim() : "1";
        const cartelaVal = idxCartela >= 0 && row[idxCartela] ? String(row[idxCartela]).trim() : String(r);
        const ncartelaVal = idxNcartela >= 0 && row[idxNcartela] ? String(row[idxNcartela]).trim() : "";
        registerCard(serieVal, cartelaVal, ncartelaVal, grid, r);
      }
    } else {
      for (let r = 1; r < rows.length; r += 1) {
        const row = rows[r];
        const nums = [];
        for (let c = 0; c < row.length; c += 1) {
          if (c === idxSerie || c === idxCartela || c === idxNcartela) continue;
          const v = String(row[c] || "").trim();
          if (/^\d+$/.test(v)) nums.push(formatNumDisplay(v));
        }
        if (nums.length < 4) continue;
        const cols = nums.length % 5 === 0 ? 5 : Math.ceil(Math.sqrt(nums.length));
        const grid = [];
        for (let i = 0; i < nums.length; i += cols) {
          grid.push(nums.slice(i, i + cols));
        }
        const serieVal = idxSerie >= 0 && row[idxSerie] ? String(row[idxSerie]).trim() : "1";
        const cartelaVal = idxCartela >= 0 && row[idxCartela] ? String(row[idxCartela]).trim() : String(r);
        const ncartelaVal = idxNcartela >= 0 && row[idxNcartela] ? String(row[idxNcartela]).trim() : "";
        registerCard(serieVal, cartelaVal, ncartelaVal, grid, r);
      }
    }

    if (allCards.length === 0) {
      throw new Error("Não foi possível identificar cartelas válidas neste arquivo.");
    }

    const inferredMaxBalls = opts.maxBalls
      ? normalizeBallCount(opts.maxBalls, 90)
      : normalizeBallCount(maxNumFound, 90);

    return {
      filename,
      isBuiltinModel: Boolean(opts.isBuiltinModel),
      hasNcartela: byNcartelaNum.size > 0,
      maxBalls: inferredMaxBalls,
      seriesOrder,
      bySerie,
      allCards,
      byNcartelaNum,
      rows: allCards[0].rows,
      cols: allCards[0].cols
    };
  }

  async function handleFileSelected(file) {
    if (!file) return;
    try {
      const name = file.name || "planilha";
      let rows;
      if (/\.xlsx$/i.test(name)) {
        const buf = await file.arrayBuffer();
        rows = await parseXlsxRows(buf);
      } else {
        const txt = await file.text();
        rows = parseCsvRows(txt);
      }
      state.activeBuiltinKey = null;
      const parsed = buildStructuredCardsFromRows(rows, name, { isBuiltinModel: false });
      applyLoadedFileData(parsed);
      showToast(`Arquivo "${name}" carregado: ${parsed.allCards.length} cartelas!`, "success");
    } catch (err) {
      showToast(`Erro ao ler arquivo: ${err.message || err}`);
    }
  }

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-model-src="${src}"]`);
      if (existing) {
        resolve();
        return;
      }
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.dataset.modelSrc = src;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Não foi possível carregar ${src}`));
      document.head.appendChild(s);
    });
  }

  async function loadBuiltinModel(modelKey, scriptPath) {
    try {
      if (!window.__BINGO_MODELS__ || !window.__BINGO_MODELS__[modelKey]) {
        showToast("Carregando modelo...", "default");
        await loadScriptOnce(scriptPath);
      }
      const model = window.__BINGO_MODELS__ && window.__BINGO_MODELS__[modelKey];
      if (!model || !model.csv) {
        throw new Error("Dados do modelo indisponíveis.");
      }
      const rows = parseCsvRows(model.csv);
      state.activeBuiltinKey = modelKey;
      const parsed = buildStructuredCardsFromRows(rows, model.name, {
        isBuiltinModel: true,
        maxBalls: model.maxBalls
      });
      applyLoadedFileData(parsed);
      showToast(`Modelo ${model.name} carregado (${parsed.allCards.length} cartelas)!`, "success");
    } catch (err) {
      showToast(`Erro ao carregar modelo: ${err.message || err}`);
    }
  }

  function updateBuiltinButtonsUI() {
    if (!el.builtinModelsGroup) return;
    el.builtinModelsGroup.querySelectorAll(".model-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.model === state.activeBuiltinKey);
    });
  }

  function applyLoadedFileData(parsed) {
    state.fileData = parsed;
    state.currentSerie = parsed.seriesOrder[0];
    state.highlightedCardUid = null;
    state.selectedFileCards = [];
    updateBuiltinButtonsUI();

    el.fileLoadedArea.classList.remove("hidden");
    el.fileNameLabel.textContent = parsed.filename;
    el.fileStatsLabel.textContent = `${parsed.seriesOrder.length} séries • ${parsed.allCards.length} cartelas • Grade ${parsed.rows}×${parsed.cols} • ${parsed.maxBalls} bolas`;

    // Mostra a busca por Cartela Inicial/Final (sem zeros) nos modelos prontos ou planilhas com NCARTELA
    el.ncartelaSearchBox.classList.toggle("hidden", !parsed.hasNcartela);

    el.serieSelect.innerHTML = "";
    const frag = document.createDocumentFragment();
    parsed.seriesOrder.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s;
      opt.textContent = `Série ${s}`;
      frag.appendChild(opt);
    });
    el.serieSelect.appendChild(frag);
    el.serieSelect.value = state.currentSerie;

    el.serieJumpInput.value = "";
    el.cardNumStartInput.value = "";
    el.cardNumEndInput.value = "";

    renderSerieCards();
    renderSelectedTray();
  }

  function renderSerieCards() {
    if (!state.fileData) return;
    const serie = state.currentSerie;
    const cards = state.fileData.bySerie.get(serie) || [];
    el.serieHeading.textContent = `Cartelas da Série ${serie} (${cards.length} disponíveis)`;
    el.serieSelect.value = serie;

    el.serieCardsList.innerHTML = "";
    let foundEl = null;

    cards.forEach((card) => {
      const isSelected = state.selectedFileCards.some((c) => c.uid === card.uid);
      const isHighlighted = state.highlightedCardUid === card.uid;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "preview-card" + (isSelected ? " selected" : "") + (isHighlighted ? " flash-found" : "");

      const head = document.createElement("div");
      head.className = "preview-card-head";
      const title = document.createElement("span");
      title.className = "preview-card-title";
      const displayNum = card.ncartelaNum !== null ? String(card.ncartelaNum) : card.ncartela;
      title.textContent = displayNum
        ? `Cartela ${card.cartela} • Nº ${displayNum} (${card.ncartela})`
        : `Cartela ${card.cartela}`;

      const badge = document.createElement("span");
      badge.className = "preview-check";
      badge.textContent = isSelected ? "✓ Selecionada" : "+ Selecionar";
      head.append(title, badge);

      const grid = document.createElement("div");
      grid.className = "preview-mini-grid";
      grid.style.gridTemplateColumns = `repeat(${card.cols}, minmax(0, 1fr))`;

      card.grid.forEach((row) => {
        row.forEach((num) => {
          const cell = document.createElement("div");
          cell.className = "preview-mini-cell";
          cell.textContent = num;
          grid.appendChild(cell);
        });
      });

      btn.append(head, grid);
      btn.addEventListener("click", () => toggleSelectFileCard(card));
      el.serieCardsList.appendChild(btn);
      if (isHighlighted && !foundEl) foundEl = btn;
    });

    if (foundEl) {
      foundEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function toggleSelectFileCard(card) {
    const existingIdx = state.selectedFileCards.findIndex((c) => c.uid === card.uid);
    if (existingIdx >= 0) {
      state.selectedFileCards.splice(existingIdx, 1);
    } else {
      if (state.selectedFileCards.length >= MAX_CARDS) {
        showToast(`Limite máximo de ${MAX_CARDS} cartelas atingido para caber bem na tela.`);
        return;
      }
      state.selectedFileCards.push(card);
    }
    renderSerieCards();
    renderSelectedTray();
  }

  function selectAllCurrentSerie() {
    if (!state.fileData) return;
    const cards = state.fileData.bySerie.get(state.currentSerie) || [];
    let added = 0;
    for (const card of cards) {
      if (state.selectedFileCards.some((c) => c.uid === card.uid)) continue;
      if (state.selectedFileCards.length >= MAX_CARDS) {
        showToast(`Máximo de ${MAX_CARDS} cartelas atingido! Nem todas da série puderam ser adicionadas.`);
        break;
      }
      state.selectedFileCards.push(card);
      added += 1;
    }
    if (added > 0) {
      renderSerieCards();
      renderSelectedTray();
    }
  }

  function renderSelectedTray() {
    const count = state.selectedFileCards.length;
    el.selectedCountBadge.textContent = `${count} / ${MAX_CARDS}`;
    el.btnStartFile.disabled = count === 0;
    el.btnStartFile.textContent = `▶ ACOMPANHAR BINGO (${count} ${count === 1 ? "CARTELA" : "CARTELAS"})`;

    el.selectedChips.innerHTML = "";
    if (count === 0) {
      const empty = document.createElement("span");
      empty.className = "empty-chips";
      empty.textContent = "Nenhuma cartela selecionada ainda. Toque nas cartelas acima ou busque pelo número.";
      el.selectedChips.appendChild(empty);
      return;
    }

    state.selectedFileCards.forEach((card, idx) => {
      const chip = document.createElement("span");
      chip.className = "sel-chip";
      const label = document.createElement("span");
      const shortNum = card.ncartelaNum !== null ? String(card.ncartelaNum) : card.ncartela;
      label.textContent = shortNum
        ? `S${card.serie} • Nº ${shortNum}`
        : `S${card.serie} • C${card.cartela}`;

      const rm = document.createElement("button");
      rm.type = "button";
      rm.title = "Remover";
      rm.textContent = "×";
      rm.addEventListener("click", () => {
        state.selectedFileCards.splice(idx, 1);
        renderSerieCards();
        renderSelectedTray();
      });

      chip.append(label, rm);
      el.selectedChips.appendChild(chip);
    });
  }

  function jumpToSerieNumber() {
    if (!state.fileData) return;
    const raw = (el.serieJumpInput.value || "").trim();
    if (!raw) {
      showToast("Digite o número da Série para localizar.");
      return;
    }
    const cleanNum = parseBallInt(raw);
    const serieTarget = state.fileData.seriesOrder.find((s) => {
      if (s === raw) return true;
      if (cleanNum !== null && /^\d+$/.test(s) && parseInt(s, 10) === cleanNum) return true;
      return false;
    });

    if (!serieTarget) {
      showToast(`Série "${raw}" não encontrada neste arquivo.`);
      return;
    }

    state.currentSerie = serieTarget;
    state.highlightedCardUid = null;
    renderSerieCards();
    showToast(`Exibindo Série ${serieTarget}!`, "success");
  }

  function searchAndSelectCardRange() {
    if (!state.fileData) return;
    const startVal = parseBallInt(el.cardNumStartInput.value);
    const endRaw = (el.cardNumEndInput.value || "").trim();
    const endValParsed = endRaw ? parseBallInt(endRaw) : startVal;

    if (startVal === null || startVal < 1) {
      showToast("Digite o número inicial da cartela (sem zeros, ex: 25).");
      el.cardNumStartInput.focus();
      return;
    }

    let lo = startVal;
    let hi = endValParsed !== null && endValParsed >= 1 ? endValParsed : startVal;
    if (hi < lo) [lo, hi] = [hi, lo];

    const found = [];
    for (let num = lo; num <= hi; num += 1) {
      const card = state.fileData.byNcartelaNum.get(num);
      if (card) found.push(card);
    }

    if (found.length === 0) {
      showToast(`Nenhuma cartela encontrada entre Nº ${lo} e ${hi}.`);
      return;
    }

    let added = 0;
    let limitReached = false;
    for (const card of found) {
      if (state.selectedFileCards.some((c) => c.uid === card.uid)) continue;
      if (state.selectedFileCards.length >= MAX_CARDS) {
        limitReached = true;
        break;
      }
      state.selectedFileCards.push(card);
      added += 1;
    }

    const firstCard = found[0];
    state.currentSerie = firstCard.serie;
    state.highlightedCardUid = firstCard.uid;
    renderSerieCards();
    renderSelectedTray();

    if (limitReached) {
      showToast(`Limite de ${MAX_CARDS} cartelas atingido (${added} adicionada(s)).`);
    } else if (added > 0) {
      showToast(
        lo === hi
          ? `Cartela Nº ${lo} localizada e selecionada (Série ${firstCard.serie})!`
          : `Selecionadas ${added} cartela(s) entre Nº ${lo} e ${hi}!`,
        "success"
      );
    } else {
      showToast(`Cartela(s) Nº ${lo}${hi !== lo ? " a " + hi : ""} já estão selecionadas (Série ${firstCard.serie}).`);
    }
  }

  function startFromFile() {
    if (state.selectedFileCards.length === 0) return;
    const prepared = state.selectedFileCards.slice(0, MAX_CARDS).map((card, i) => ({
      id: `file-${i}-${card.uid}`,
      title: `Série ${card.serie} • Cartela ${card.cartela}`,
      subtitle: card.ncartelaNum !== null ? `Nº ${card.ncartelaNum}` : (card.ncartela ? `Nº ${card.ncartela}` : `${card.rows}×${card.cols}`),
      rows: card.rows,
      cols: card.cols,
      grid: card.grid.map((r) => [...r]),
      lit: card.grid.map((r) => r.map(() => false))
    }));
    startPlaySession(prepared, state.fileData.maxBalls);
  }

  // ===================== CONFERÊNCIA AO VIVO =====================
  function inferMaxBallsFromCards(cards, explicitMax) {
    if (explicitMax) return normalizeBallCount(explicitMax, 90);
    let maxN = 0;
    cards.forEach((card) => {
      card.grid.forEach((row) => {
        row.forEach((val) => {
          const n = parseInt(val, 10);
          if (!Number.isNaN(n) && n > maxN) maxN = n;
        });
      });
    });
    return normalizeBallCount(maxN, 90);
  }

  function startPlaySession(cards, maxBalls) {
    state.playCards = cards;
    state.playMaxBalls = inferMaxBallsFromCards(cards, maxBalls);
    state.calledBalls = [];
    state.undoStack = [];
    state.inPlay = true;
    saveState();
    showPlayScreen();
  }

  function showSetupScreen() {
    state.inPlay = false;
    closeBallBoardModal();
    saveState();
    el.playScreen.classList.remove("active");
    el.setupScreen.classList.add("active");
    el.btnResumePlay.classList.toggle("hidden", state.playCards.length === 0);
  }

  function showPlayScreen() {
    el.setupScreen.classList.remove("active");
    el.playScreen.classList.add("active");
    updateBallBoardButtonLabel();
    renderPlayBoard();
    updateSoundBtnUI();
  }

  function updateBallBoardButtonLabel() {
    if (el.btnOpenBallBoard) {
      el.btnOpenBallBoard.textContent = `🎱 Painel 1–${state.playMaxBalls}`;
    }
  }

  function analyzeCard(card) {
    let litCount = 0;
    let totalCount = 0;
    const completedRows = [];
    for (let r = 0; r < card.rows; r += 1) {
      let rowLit = 0;
      const rowLen = card.grid[r].length;
      for (let c = 0; c < rowLen; c += 1) {
        totalCount += 1;
        if (card.lit[r][c]) {
          litCount += 1;
          rowLit += 1;
        }
      }
      if (rowLen > 0 && rowLit === rowLen) {
        completedRows.push(r);
      }
    }
    const isBingo = totalCount > 0 && litCount === totalCount;
    return { litCount, totalCount, completedRows, isBingo };
  }

  function renderPlayBoard() {
    // Sempre exibe 6 espaços (as não selecionadas ficam totalmente em branco)
    el.cardsBoard.dataset.count = String(MAX_CARDS);
    el.cardsBoard.innerHTML = "";

    for (let slotIdx = 0; slotIdx < MAX_CARDS; slotIdx += 1) {
      const card = state.playCards[slotIdx];
      if (!card) {
        const blankEl = document.createElement("section");
        blankEl.className = "play-card play-card-blank";
        blankEl.setAttribute("aria-hidden", "true");
        el.cardsBoard.appendChild(blankEl);
        continue;
      }

      const cardIdx = slotIdx;
      const stats = analyzeCard(card);
      const cardEl = document.createElement("section");
      cardEl.className = "play-card";
      if (stats.completedRows.length > 0) cardEl.classList.add("has-line");
      if (stats.isBingo) cardEl.classList.add("is-bingo");

      const head = document.createElement("div");
      head.className = "play-card-head";

      const title = document.createElement("div");
      title.className = "play-card-title";
      title.textContent = card.subtitle ? `${card.title} (${card.subtitle})` : card.title;

      const badges = document.createElement("div");
      badges.className = "play-card-badges";

      const prog = document.createElement("span");
      prog.className = "card-prog";
      prog.textContent = `${stats.litCount}/${stats.totalCount}`;
      badges.appendChild(prog);

      if (stats.isBingo) {
        const b = document.createElement("span");
        b.className = "badge-bingo";
        b.textContent = "🏆 BINGO!";
        badges.appendChild(b);
      } else if (stats.completedRows.length > 0) {
        const l = document.createElement("span");
        l.className = "badge-line";
        l.textContent = stats.completedRows.length === 1 ? "LINHA!" : `${stats.completedRows.length} LINHAS!`;
        badges.appendChild(l);
      }

      head.append(title, badges);

      const gridEl = document.createElement("div");
      gridEl.className = "play-card-grid";
      gridEl.style.gridTemplateColumns = `repeat(${card.cols}, minmax(0, 1fr))`;
      gridEl.style.gridTemplateRows = `repeat(${card.rows}, minmax(0, 1fr))`;

      const rowSet = new Set(stats.completedRows);
      for (let r = 0; r < card.rows; r += 1) {
        const rowDone = rowSet.has(r);
        for (let c = 0; c < card.grid[r].length; c += 1) {
          const isLit = Boolean(card.lit[r][c]);
          const cellBtn = document.createElement("button");
          cellBtn.type = "button";
          cellBtn.className = "num-cell" + (isLit ? " lit" : "") + (isLit && rowDone ? " row-complete" : "");
          cellBtn.textContent = card.grid[r][c];
          cellBtn.setAttribute("aria-pressed", isLit ? "true" : "false");
          cellBtn.addEventListener("click", () => togglePlayCell(cardIdx, r, c));
          gridEl.appendChild(cellBtn);
        }
      }

      cardEl.append(head, gridEl);
      el.cardsBoard.appendChild(cardEl);
    }

    updatePlayMetrics();
    requestAnimationFrame(fitPlayCellFonts);
  }

  function hasNumberLitAnywhere(numInt) {
    for (const card of state.playCards) {
      for (let r = 0; r < card.rows; r += 1) {
        for (let c = 0; c < card.grid[r].length; c += 1) {
          if (parseInt(card.grid[r][c], 10) === numInt && card.lit[r][c]) {
            return true;
          }
        }
      }
    }
    return false;
  }

  function setBallCalledState(numInt, shouldBeCalled) {
    const idx = state.calledBalls.indexOf(numInt);
    if (shouldBeCalled && idx < 0) {
      state.calledBalls.push(numInt);
    } else if (!shouldBeCalled && idx >= 0) {
      state.calledBalls.splice(idx, 1);
    }
  }

  function togglePlayCell(cardIdx, r, c) {
    const card = state.playCards[cardIdx];
    if (!card) return;

    const beforeStats = analyzeCard(card);
    const prevLit = Boolean(card.lit[r][c]);
    const nextLit = !prevLit;
    const ballNum = parseInt(card.grid[r][c], 10);
    const prevCalledHas = !Number.isNaN(ballNum) && state.calledBalls.includes(ballNum);

    card.lit[r][c] = nextLit;
    if (!Number.isNaN(ballNum)) {
      if (nextLit) {
        setBallCalledState(ballNum, true);
      } else if (!hasNumberLitAnywhere(ballNum)) {
        setBallCalledState(ballNum, false);
      }
    }

    state.undoStack.push({ kind: "cell", cardIdx, r, c, prevLit, ballNum, prevCalledHas });
    if (state.undoStack.length > 250) state.undoStack.shift();

    const afterStats = analyzeCard(card);

    if (nextLit) {
      vibrate(14);
      if (!beforeStats.isBingo && afterStats.isBingo) {
        soundBingo();
        vibrate([40, 40, 80]);
        showToast(`🏆 BINGO! ${card.title} completa!`, "bingo");
      } else if (afterStats.completedRows.length > beforeStats.completedRows.length) {
        soundLine();
        vibrate([25, 30, 25]);
        showToast(`✨ LINHA fechada na ${card.title}!`, "success");
      } else {
        soundLit();
      }
    } else {
      soundUnlit();
    }

    saveState();
    renderPlayBoard();
    if (!el.ballBoardModal.classList.contains("hidden")) {
      renderBallBoardModal();
    }
  }

  function applyBallCall(ballNum, mode) {
    // mode: "mark" (from text input) or "toggle" (from Painel de Bolas 1..N)
    if (Number.isNaN(ballNum) || ballNum < 1) return;

    const alreadyCalled = state.calledBalls.includes(ballNum);
    const targetLit = mode === "toggle" ? !alreadyCalled : true;

    const changes = [];
    let newLineCard = null;
    let newBingoCard = null;
    let matchedCount = 0;

    state.playCards.forEach((card, cardIdx) => {
      const beforeStats = analyzeCard(card);
      let cardChanged = false;
      for (let r = 0; r < card.rows; r += 1) {
        for (let c = 0; c < card.grid[r].length; c += 1) {
          if (parseInt(card.grid[r][c], 10) === ballNum) {
            matchedCount += 1;
            const prevLit = Boolean(card.lit[r][c]);
            if (prevLit !== targetLit) {
              changes.push({ cardIdx, r, c, prevLit });
              card.lit[r][c] = targetLit;
              cardChanged = true;
            }
          }
        }
      }
      if (cardChanged && targetLit) {
        const afterStats = analyzeCard(card);
        if (!beforeStats.isBingo && afterStats.isBingo && !newBingoCard) {
          newBingoCard = card;
        } else if (afterStats.completedRows.length > beforeStats.completedRows.length && !newLineCard) {
          newLineCard = card;
        }
      }
    });

    if (mode === "mark" && alreadyCalled && changes.length === 0) {
      showToast(`Bola ${formatNumDisplay(ballNum)} já está marcada!`);
      return;
    }

    const prevCalledHas = alreadyCalled;
    setBallCalledState(ballNum, targetLit);

    state.undoStack.push({
      kind: "ball",
      ballNum,
      prevCalledHas,
      changes
    });
    if (state.undoStack.length > 250) state.undoStack.shift();

    const formatted = formatNumDisplay(ballNum);
    if (targetLit) {
      vibrate(14);
      if (newBingoCard) {
        soundBingo();
        vibrate([40, 40, 80]);
        showToast(`🏆 BINGO! Bola ${formatted} fechou ${newBingoCard.title}!`, "bingo");
      } else if (newLineCard) {
        soundLine();
        vibrate([25, 30, 25]);
        showToast(`✨ LINHA com a bola ${formatted} na ${newLineCard.title}!`, "success");
      } else if (matchedCount > 0) {
        soundLit();
        showToast(`Bola ${formatted} marcada em ${matchedCount} ${matchedCount === 1 ? "cartela" : "cartelas"}!`, "success");
      } else {
        soundUnlit();
        showToast(`Bola ${formatted} sorteada (não está nas suas cartelas).`);
      }
    } else {
      soundUnlit();
      showToast(`Bola ${formatted} desmarcada.`);
    }

    saveState();
    renderPlayBoard();
    if (!el.ballBoardModal.classList.contains("hidden")) {
      renderBallBoardModal();
    }
  }

  function submitTypedBall() {
    const num = parseBallInt(el.callBallInput.value);
    if (num === null || num < 1) {
      showToast("Digite um número válido para marcar.");
      el.callBallInput.focus();
      return;
    }
    if (num > state.playMaxBalls) {
      showToast(`Número ${num} passa do limite configurado (${state.playMaxBalls} bolas).`);
      el.callBallInput.select();
      return;
    }
    el.callBallInput.value = "";
    applyBallCall(num, "mark");
    el.callBallInput.focus();
  }

  function openBallBoardModal() {
    el.chkAutoCloseBallBoard.checked = state.autoCloseBallBoard;
    renderBallBoardModal();
    el.ballBoardModal.classList.remove("hidden");
  }

  function closeBallBoardModal() {
    el.ballBoardModal.classList.add("hidden");
  }

  function renderBallBoardModal() {
    const maxBalls = state.playMaxBalls;
    el.ballBoardTitle.textContent = `🎱 Painel de Bolas (1 a ${maxBalls})`;

    el.ballBoardModal.querySelectorAll(".board-range-btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.balls) === maxBalls);
    });

    const calledSet = new Set(state.calledBalls);
    const inCardSet = new Set();
    state.playCards.forEach((card) => {
      card.grid.forEach((row) => {
        row.forEach((v) => {
          const n = parseInt(v, 10);
          if (!Number.isNaN(n)) inCardSet.add(n);
        });
      });
    });

    const calledCount = state.calledBalls.filter((n) => n >= 1 && n <= maxBalls).length;
    el.ballBoardStatus.textContent = `${calledCount} / ${maxBalls} sorteadas`;

    el.ballBoardGrid.innerHTML = "";
    const frag = document.createDocumentFragment();
    for (let n = 1; n <= maxBalls; n += 1) {
      const btn = document.createElement("button");
      btn.type = "button";
      const isCalled = calledSet.has(n);
      const isInCard = inCardSet.has(n);
      btn.className = "ball-num-btn" + (isCalled ? " called" : "") + (isInCard ? " in-card" : "");
      btn.textContent = n < 10 ? "0" + n : String(n);
      btn.setAttribute("aria-pressed", isCalled ? "true" : "false");
      btn.addEventListener("click", () => {
        applyBallCall(n, "toggle");
        if (state.autoCloseBallBoard && !isCalled) {
          closeBallBoardModal();
        }
      });
      frag.appendChild(btn);
    }
    el.ballBoardGrid.appendChild(frag);
  }

  function undoLastMark() {
    const last = state.undoStack.pop();
    if (!last) return;

    if (last.kind === "ball") {
      last.changes.forEach((ch) => {
        const card = state.playCards[ch.cardIdx];
        if (card) card.lit[ch.r][ch.c] = ch.prevLit;
      });
      setBallCalledState(last.ballNum, last.prevCalledHas);
    } else {
      const card = state.playCards[last.cardIdx];
      if (card) card.lit[last.r][last.c] = last.prevLit;
      if (!Number.isNaN(last.ballNum)) {
        setBallCalledState(last.ballNum, last.prevCalledHas);
      }
    }

    soundUnlit();
    saveState();
    renderPlayBoard();
    if (!el.ballBoardModal.classList.contains("hidden")) {
      renderBallBoardModal();
    }
  }

  function resetAllMarks() {
    const hasAnyLit = state.playCards.some((card) => card.lit.some((row) => row.some(Boolean)));
    const hasCalled = state.calledBalls.length > 0;
    if (!hasAnyLit && !hasCalled) return;
    if (!window.confirm("Apagar todas as marcações e reiniciar o painel de bolas para uma nova rodada?")) {
      return;
    }
    state.playCards.forEach((card) => {
      card.lit = card.lit.map((row) => row.map(() => false));
    });
    state.calledBalls = [];
    state.undoStack = [];
    saveState();
    renderPlayBoard();
    if (!el.ballBoardModal.classList.contains("hidden")) {
      renderBallBoardModal();
    }
    showToast("Marcações zeradas! Boa sorte na nova rodada.", "success");
  }

  function updatePlayMetrics() {
    const totalCards = state.playCards.length;
    let totalLit = 0;
    let totalCells = 0;
    let totalLines = 0;
    let totalBingos = 0;

    state.playCards.forEach((card) => {
      const st = analyzeCard(card);
      totalLit += st.litCount;
      totalCells += st.totalCount;
      totalLines += st.completedRows.length;
      if (st.isBingo) totalBingos += 1;
    });

    el.metricCards.textContent = `${totalCards} ${totalCards === 1 ? "cartela" : "cartelas"}`;
    el.metricMarked.textContent = `${totalLit}/${totalCells} acesos`;
    el.metricLines.textContent = `${totalLines} ${totalLines === 1 ? "Linha" : "Linhas"}`;
    el.metricLines.classList.toggle("hidden", totalLines === 0);
    el.metricBingo.textContent = totalBingos > 1 ? `🏆 ${totalBingos} BINGOS!` : "🏆 BINGO!";
    el.metricBingo.classList.toggle("hidden", totalBingos === 0);
    el.btnUndo.disabled = state.undoStack.length === 0;
  }

  function fitPlayCellFonts() {
    if (!el.playScreen.classList.contains("active")) return;
    const grids = el.cardsBoard.querySelectorAll(".play-card:not(.play-card-blank) .play-card-grid");
    grids.forEach((grid, idx) => {
      const card = state.playCards[idx];
      if (!card) return;
      const rect = grid.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const cellW = rect.width / Math.max(1, card.cols);
      const cellH = rect.height / Math.max(1, card.rows);
      const fontSize = Math.max(12, Math.min(cellW * 0.44, cellH * 0.54, 56));
      grid.querySelectorAll(".num-cell").forEach((btn) => {
        btn.style.fontSize = `${Math.round(fontSize)}px`;
      });
    });
  }

  function updateSoundBtnUI() {
    el.btnToggleSound.textContent = state.soundEnabled ? "🔊 Som" : "🔇 Mudo";
    el.btnToggleSound.classList.toggle("active-toggle", state.soundEnabled);
  }

  // ===================== EVENTOS & INICIALIZAÇÃO =====================
  function setActiveTab(tab) {
    state.activeTab = tab;
    const isManual = tab === "manual";
    el.tabManual.classList.toggle("active", isManual);
    el.tabManual.setAttribute("aria-selected", isManual ? "true" : "false");
    el.tabFile.classList.toggle("active", !isManual);
    el.tabFile.setAttribute("aria-selected", !isManual ? "true" : "false");
    el.panelManual.classList.toggle("active", isManual);
    el.panelFile.classList.toggle("active", !isManual);
    saveState();
  }

  function bindEvents() {
    el.tabManual.addEventListener("click", () => setActiveTab("manual"));
    el.tabFile.addEventListener("click", () => setActiveTab("file"));

    el.btnResumePlay.addEventListener("click", () => {
      if (state.playCards.length > 0) {
        state.inPlay = true;
        saveState();
        showPlayScreen();
      }
    });

    el.btnAppleHelp.addEventListener("click", () => el.installModal.classList.remove("hidden"));
    el.btnCloseModal.addEventListener("click", () => el.installModal.classList.add("hidden"));
    el.installModal.addEventListener("click", (ev) => {
      if (ev.target === el.installModal) el.installModal.classList.add("hidden");
    });

    // Controles manuais
    el.manualCountGroup.addEventListener("click", (ev) => {
      const btn = ev.target.closest(".pill-btn");
      if (!btn) return;
      state.manualCount = clampInt(btn.dataset.count, 1, MAX_CARDS, 2);
      renderManualEditor();
      saveState();
    });

    el.manualMaxBallsGroup.addEventListener("click", (ev) => {
      const btn = ev.target.closest(".ball-limit-btn");
      if (!btn) return;
      state.manualMaxBalls = normalizeBallCount(btn.dataset.balls, 90);
      updateManualControlsUI();
      refreshManualValidation();
      saveState();
    });

    el.btnRowsDec.addEventListener("click", () => {
      state.manualRows = clampInt(state.manualRows - 1, 1, 6, 3);
      renderManualEditor();
      saveState();
    });
    el.btnRowsInc.addEventListener("click", () => {
      state.manualRows = clampInt(state.manualRows + 1, 1, 6, 3);
      renderManualEditor();
      saveState();
    });
    el.manualRowsInput.addEventListener("change", () => {
      state.manualRows = clampInt(el.manualRowsInput.value, 1, 6, 3);
      renderManualEditor();
      saveState();
    });

    el.btnColsDec.addEventListener("click", () => {
      state.manualCols = clampInt(state.manualCols - 1, 1, 9, 5);
      renderManualEditor();
      saveState();
    });
    el.btnColsInc.addEventListener("click", () => {
      state.manualCols = clampInt(state.manualCols + 1, 1, 9, 5);
      renderManualEditor();
      saveState();
    });
    el.manualColsInput.addEventListener("change", () => {
      state.manualCols = clampInt(el.manualColsInput.value, 1, 9, 5);
      renderManualEditor();
      saveState();
    });

    document.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.manualRows = clampInt(btn.dataset.rows, 1, 6, 3);
        state.manualCols = clampInt(btn.dataset.cols, 1, 9, 5);
        renderManualEditor();
        saveState();
      });
    });

    el.btnFillExample.addEventListener("click", fillExampleManual);
    el.btnClearManual.addEventListener("click", () => {
      for (let i = 0; i < MAX_CARDS; i += 1) {
        if (state.manualCards[i]) {
          state.manualCards[i].grid = [];
        }
      }
      renderManualEditor();
      saveState();
    });
    el.btnStartManual.addEventListener("click", startFromManual);

    // Modelos prontos embutidos
    if (el.builtinModelsGroup) {
      el.builtinModelsGroup.addEventListener("click", (ev) => {
        const btn = ev.target.closest(".model-btn");
        if (!btn) return;
        loadBuiltinModel(btn.dataset.model, btn.dataset.script);
      });
    }

    // Arquivo externo
    el.btnPickFile.addEventListener("click", () => el.fileInput.click());
    el.fileInput.addEventListener("change", () => {
      if (el.fileInput.files && el.fileInput.files[0]) {
        handleFileSelected(el.fileInput.files[0]);
        el.fileInput.value = "";
      }
    });

    el.dropZone.addEventListener("dragover", (ev) => {
      ev.preventDefault();
      el.dropZone.classList.add("drag-over");
    });
    el.dropZone.addEventListener("dragleave", () => el.dropZone.classList.remove("drag-over"));
    el.dropZone.addEventListener("drop", (ev) => {
      ev.preventDefault();
      el.dropZone.classList.remove("drag-over");
      const file = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
      if (file) handleFileSelected(file);
    });

    el.serieSelect.addEventListener("change", () => {
      state.currentSerie = el.serieSelect.value;
      state.highlightedCardUid = null;
      renderSerieCards();
    });
    el.btnPrevSerie.addEventListener("click", () => {
      if (!state.fileData) return;
      const idx = state.fileData.seriesOrder.indexOf(state.currentSerie);
      if (idx > 0) {
        state.currentSerie = state.fileData.seriesOrder[idx - 1];
        state.highlightedCardUid = null;
        renderSerieCards();
      }
    });
    el.btnNextSerie.addEventListener("click", () => {
      if (!state.fileData) return;
      const idx = state.fileData.seriesOrder.indexOf(state.currentSerie);
      if (idx >= 0 && idx < state.fileData.seriesOrder.length - 1) {
        state.currentSerie = state.fileData.seriesOrder[idx + 1];
        state.highlightedCardUid = null;
        renderSerieCards();
      }
    });

    el.btnSerieJump.addEventListener("click", jumpToSerieNumber);
    el.serieJumpInput.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") jumpToSerieNumber();
    });

    el.btnSearchCardsRange.addEventListener("click", searchAndSelectCardRange);
    el.cardNumStartInput.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") searchAndSelectCardRange();
    });
    el.cardNumEndInput.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") searchAndSelectCardRange();
    });

    el.btnSelectAllSerie.addEventListener("click", selectAllCurrentSerie);
    el.btnClearSelected.addEventListener("click", () => {
      state.selectedFileCards = [];
      state.highlightedCardUid = null;
      renderSerieCards();
      renderSelectedTray();
    });
    el.btnStartFile.addEventListener("click", startFromFile);

    // Conferência ao vivo
    el.btnBackSetup.addEventListener("click", showSetupScreen);
    el.btnCallBall.addEventListener("click", submitTypedBall);
    el.callBallInput.addEventListener("input", () => {
      const clean = el.callBallInput.value.replace(/[^\d]/g, "").slice(0, 3);
      if (el.callBallInput.value !== clean) el.callBallInput.value = clean;
    });
    el.callBallInput.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        submitTypedBall();
      }
    });

    el.btnOpenBallBoard.addEventListener("click", openBallBoardModal);
    el.btnCloseBallBoard.addEventListener("click", closeBallBoardModal);
    el.ballBoardModal.addEventListener("click", (ev) => {
      if (ev.target === el.ballBoardModal) closeBallBoardModal();
    });
    el.ballBoardModal.addEventListener("click", (ev) => {
      const btn = ev.target.closest(".board-range-btn");
      if (!btn) return;
      state.playMaxBalls = normalizeBallCount(btn.dataset.balls, 90);
      updateBallBoardButtonLabel();
      saveState();
      renderBallBoardModal();
    });
    el.chkAutoCloseBallBoard.addEventListener("change", () => {
      state.autoCloseBallBoard = el.chkAutoCloseBallBoard.checked;
      saveState();
    });

    el.btnUndo.addEventListener("click", undoLastMark);
    el.btnResetMarks.addEventListener("click", resetAllMarks);
    el.btnToggleSound.addEventListener("click", () => {
      state.soundEnabled = !state.soundEnabled;
      updateSoundBtnUI();
      saveState();
      if (state.soundEnabled) soundLit();
    });
    el.btnFullscreen.addEventListener("click", () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });

    window.addEventListener("resize", () => requestAnimationFrame(fitPlayCellFonts));
    window.addEventListener("orientationchange", () => setTimeout(fitPlayCellFonts, 120));
  }

  function registerServiceWorker() {
    if ("serviceWorker" in navigator && window.location.protocol !== "file:") {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  function init() {
    loadState();
    bindEvents();
    setActiveTab(state.activeTab);
    renderManualEditor();
    el.btnResumePlay.classList.toggle("hidden", state.playCards.length === 0);

    if (state.inPlay && state.playCards.length > 0) {
      showPlayScreen();
    }
    registerServiceWorker();
  }

  init();
})();
