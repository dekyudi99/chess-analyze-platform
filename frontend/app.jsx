const { useState, useEffect, useRef, useMemo } = React;
const {
  START_FEN,
  PIECE_SVG,
  PIECE_FIGURINE,
  LABEL_INFO,
  DEPTH_CONFIG,
  getLabelInfo: coreGetLabelInfo,
  formatSanWithFigurine: coreFormatSan,
  parseFenBoard: coreParseFenBoard,
  applyUciToFen: coreApplyUciToFen,
  getCapturedAndMaterial: coreGetCaptured,
  evalText: coreEvalText,
  evalWhitePercent: coreEvalPercent,
  sqToCoords: coreSqToCoords,
  countPgnPlies: coreCountPgnPlies,
  formatDuration: coreFormatDuration,
} = window.ChessCore;

function getLabelInfo(label) {
  return coreGetLabelInfo(label);
}

function formatSanWithFigurine(san) {
  return coreFormatSan(san);
}

function parseFenBoard(fen) {
  return coreParseFenBoard(fen);
}

function applyUciToFen(fen, uci) {
  return coreApplyUciToFen(fen, uci);
}

function getCapturedAndMaterial(fen) {
  return coreGetCaptured(fen);
}

function evalText(cp) {
  return coreEvalText(cp);
}

function evalWhitePercent(cp) {
  return coreEvalPercent(cp);
}

function sqToCoords(sq, flipped) {
  return coreSqToCoords(sq, flipped);
}

function RenderArrow({ fromSq, toSq, piece, flipped, color, markerId, opacity = 0.88, dashed = false }) {
  const start = sqToCoords(fromSq, flipped);
  const end = sqToCoords(toSq, flipped);
  if (!start || !end) return null;

  const isKnight =
    piece === "N" ||
    (Math.abs(end.col - start.col) === 1 && Math.abs(end.row - start.row) === 2) ||
    (Math.abs(end.col - start.col) === 2 && Math.abs(end.row - start.row) === 1);

  const headPad = 3.2;

  if (isKnight && (start.col !== end.col && start.row !== end.row)) {
    // Bentuk L mengikuti gerak kuda: bergerak sepanjang sumbu 2 kotak dulu, lalu belok 90 derajat 1 kotak
    const dCol = Math.abs(end.col - start.col);
    const dRow = Math.abs(end.row - start.row);
    const corner =
      dRow > dCol
        ? { x: start.x, y: end.y } // 2 vertikal, 1 horizontal
        : { x: end.x, y: start.y }; // 2 horizontal, 1 vertikal

    const dx = end.x - corner.x;
    const dy = end.y - corner.y;
    const len = Math.hypot(dx, dy) || 1;
    const endX = end.x - (dx / len) * headPad;
    const endY = end.y - (dy / len) * headPad;

    return (
      <g opacity={opacity}>
        <circle cx={start.x} cy={start.y} r="1.9" fill={color} />
        <polyline
          points={`${start.x},${start.y} ${corner.x},${corner.y} ${endX},${endY}`}
          fill="none"
          stroke={color}
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={dashed ? "3,2" : undefined}
          markerEnd={`url(#${markerId})`}
        />
      </g>
    );
  }

  // Garis lurus untuk Queen, Rook, Bishop, King, Pawn
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const endX = end.x - (dx / len) * headPad;
  const endY = end.y - (dy / len) * headPad;

  return (
    <g opacity={opacity}>
      <circle cx={start.x} cy={start.y} r="1.9" fill={color} />
      <line
        x1={start.x}
        y1={start.y}
        x2={endX}
        y2={endY}
        stroke={color}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeDasharray={dashed ? "3,2" : undefined}
        markerEnd={`url(#${markerId})`}
      />
    </g>
  );
}

function countPgnPlies(pgnText) {
  return coreCountPgnPlies(pgnText);
}

function formatDuration(sec) {
  return coreFormatDuration(sec);
}

function loadSavedHistory() {
  return window.ChessHistory.loadSavedHistory();
}

function persistSavedHistory(items) {
  return window.ChessHistory.persistSavedHistory(items);
}

function buildAnnotatedPgn(data, originalPgn = "") {
  if (!data || !data.moves) return originalPgn || "";

  // Ambil header PGN asli jika tersedia, atau bentuk header standar
  const headerLines = [];
  const origLines = (originalPgn || "").split(/\r?\n/);
  for (const line of origLines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      headerLines.push(trimmed);
    } else if (trimmed !== "") {
      break;
    }
  }

  if (headerLines.length === 0) {
    headerLines.push(`[Event "${data.event || "Chess Analysis Studio"}"]`);
    headerLines.push(`[Site "${data.site || "Local"}"]`);
    if (data.date) headerLines.push(`[Date "${data.date}"]`);
    headerLines.push(`[White "${data.white || "White"}"]`);
    headerLines.push(`[Black "${data.black || "Black"}"]`);
    headerLines.push(`[Result "${data.result || "*"}"]`);
    if (data.eco) headerLines.push(`[ECO "${data.eco}"]`);
  }
  headerLines.push(`[Annotator "Chess Analysis Studio (Stockfish)"]`);

  const NAG_MAP = {
    brilliant: "!!",
    great: "!",
    inaccuracy: "?!",
    mistake: "?",
    blunder: "??",
  };

  const bodyTokens = [];
  for (const m of data.moves) {
    if (m.color === "white") {
      bodyTokens.push(`${m.move_number}.`);
    }
    const nag = NAG_MAP[m.label] || "";
    const evStr =
      Math.abs(m.eval_cp) >= 9000
        ? m.eval_cp > 0
          ? "#+"
          : "#-"
        : (m.eval_cp / 100 >= 0 ? "+" : "") + (m.eval_cp / 100).toFixed(2);
    const lblText = getLabelInfo(m.label).text;
    const cleanComment = (m.comment || "").replace(/[{}]/g, "");
    bodyTokens.push(`${m.san}${nag} { [%eval ${evStr}] ${lblText}: ${cleanComment} }`);
  }
  bodyTokens.push(data.result || "*");

  return `${headerLines.join("\n")}\n\n${bodyTokens.join(" ")}\n`;
}

// --- WEB AUDIO API CHESS SOUND SYNTHESIZER (Loud, Crisp Wood Clack & Percussive Transient) ---
let _audioCtx = null;
let _masterComp = null;

function getAudioCtx() {
  if (!_audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      _audioCtx = new AudioContextClass();
      _masterComp = _audioCtx.createDynamicsCompressor();
      _masterComp.threshold.setValueAtTime(-14, _audioCtx.currentTime);
      _masterComp.knee.setValueAtTime(10, _audioCtx.currentTime);
      _masterComp.ratio.setValueAtTime(6, _audioCtx.currentTime);
      _masterComp.attack.setValueAtTime(0.002, _audioCtx.currentTime);
      _masterComp.release.setValueAtTime(0.12, _audioCtx.currentTime);
      _masterComp.connect(_audioCtx.destination);
    }
  }
  if (_audioCtx && _audioCtx.state === "suspended") {
    _audioCtx.resume();
  }
  return _audioCtx;
}

function playChessSound(type = "move") {
  return window.ChessAudio.playChessSound(type);
}

function playChessSoundLegacy(type = "move") {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const out = _masterComp || ctx.destination;
    const now = ctx.currentTime;

    // Noise burst (suara 'klak' kayu diletakkan di papan catur agar terdengar jelas di speaker laptop)
    const makeNoiseClick = (centerFreq, dur, vol, delay = 0) => {
      const bufSize = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.28));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(centerFreq, now + delay);
      filter.Q.setValueAtTime(1.4, now + delay);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.01, now + delay + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(now + delay);
    };

    const makeWoodTap = (freq, dur, vol, delay = 0) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + delay);
      osc.frequency.exponentialRampToValueAtTime(65, now + delay + dur);
      gain.gain.setValueAtTime(vol, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.01, now + delay + dur);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + delay);
      osc.stop(now + delay + dur);
    };

    const makeTone = (freq, dur, vol, oscType = "triangle", delay = 0) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = oscType;
      osc.frequency.setValueAtTime(freq, now + delay);
      gain.gain.setValueAtTime(vol, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.01, now + delay + dur);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + delay);
      osc.stop(now + delay + dur);
    };

    if (type === "move") {
      makeNoiseClick(1150, 0.055, 1.35, 0);
      makeWoodTap(260, 0.085, 1.15, 0);
    } else if (type === "capture") {
      makeNoiseClick(1550, 0.075, 1.75, 0);
      makeWoodTap(360, 0.1, 1.4, 0);
      makeWoodTap(175, 0.09, 1.2, 0.015);
    } else if (type === "castle") {
      makeNoiseClick(1150, 0.055, 1.3, 0);
      makeWoodTap(260, 0.08, 1.1, 0);
      makeNoiseClick(1250, 0.055, 1.3, 0.095);
      makeWoodTap(290, 0.08, 1.1, 0.095);
    } else if (type === "check") {
      makeNoiseClick(1600, 0.07, 1.5, 0);
      makeWoodTap(320, 0.09, 1.2, 0);
      makeTone(880, 0.26, 0.9, "triangle", 0.02);
      makeTone(1318.5, 0.22, 0.65, "sine", 0.05);
    } else if (type === "gameover") {
      makeTone(523.25, 0.18, 0.95, "triangle", 0);
      makeTone(659.25, 0.18, 0.95, "triangle", 0.13);
      makeTone(783.99, 0.36, 1.1, "triangle", 0.26);
    } else if (type === "correct") {
      makeTone(587.33, 0.14, 0.95, "triangle", 0);
      makeTone(880.0, 0.28, 1.05, "triangle", 0.11);
    } else if (type === "wrong") {
      makeTone(220, 0.19, 0.95, "sawtooth", 0);
      makeTone(165, 0.25, 0.95, "sawtooth", 0.15);
    }
  } catch (e) {
    // Ignore audio policy block if user hasn't interacted yet
  }
}

function getSlideOffsetPercent(fromSq, toSq, flipped) {
  const s = sqToCoords(fromSq, flipped);
  const e = sqToCoords(toSq, flipped);
  if (!s || !e) return null;
  return {
    dx: `${(s.col - e.col) * 100}%`,
    dy: `${(s.row - e.row) * 100}%`,
  };
}

function App() {
  // Mode Aplikasi Utama: "dashboard" | "analyze" | "play" | "explore"
  const [viewMode, setViewMode] = useState("dashboard");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showPlayEvalBar, setShowPlayEvalBar] = useState(true);

  const [pgn, setPgn] = useState("");
  const [depth, setDepth] = useState(14);
  const [data, setData] = useState(null);
  const [curPly, setCurPly] = useState(0);
  // Default false = Putih di bawah, Hitam di atas
  const [flipped, setFlipped] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const [showBestArrow, setShowBestArrow] = useState(true);
  const [showReplyArrow, setShowReplyArrow] = useState(true);
  const [activeTab, setActiveTab] = useState("pgn"); // Diatur sesuai viewMode
  const [loading, setLoading] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState(null); // { ply, total, san, move_number, color }
  const [savedHistory, setSavedHistory] = useState(() => loadSavedHistory());
  const [copiedPgnMsg, setCopiedPgnMsg] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [estTotalSec, setEstTotalSec] = useState(5);
  const [error, setError] = useState("");
  const [autoPlay, setAutoPlay] = useState(false);

  // State untuk Tab Explorer Pembukaan (3.865 database lokal + Lichess Master Stats)
  const [previewFen, setPreviewFen] = useState(null);
  const [previewTitle, setPreviewTitle] = useState("");
  const [localExplorer, setLocalExplorer] = useState({ opening: null, continuations: [], total_openings_in_db: 3865 });
  const [masterStats, setMasterStats] = useState(null);
  const [opQuery, setOpQuery] = useState("");
  const [opEcoFilter, setOpEcoFilter] = useState("");
  const [opCatalog, setOpCatalog] = useState({ total_catalog: 3865, items: [] });

  // State untuk Tab Latih Kesalahan (Retry Mistakes / Puzzle Mode)
  const [puzzleSideFilter, setPuzzleSideFilter] = useState("all"); // "all" | "white" | "black"
  const [puzzleIdx, setPuzzleIdx] = useState(0);
  const [puzzleSelectedSq, setPuzzleSelectedSq] = useState(null);
  const [puzzleWrongSq, setPuzzleWrongSq] = useState(null);
  const [puzzleHintLevel, setPuzzleHintLevel] = useState(0); // 0: none, 1: show from_sq, 2: show arrow
  const [puzzleState, setPuzzleState] = useState("prompt"); // "prompt" | "wrong" | "solved"
  const [solvedPlies, setSolvedPlies] = useState({});

  // State untuk Tarik Game dari Username Chess.com / Lichess
  const [importPlatform, setImportPlatform] = useState("chesscom");
  const [importUsername, setImportUsername] = useState("");
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState("");
  const [importedGames, setImportedGames] = useState(null);

  // State untuk Papan Eksplorasi Bebas ("Coba Langkah Sendiri" + Multi-PV 3 Variasi)
  const [exploreStack, setExploreStack] = useState([]); // [{ fen, san, from_sq, to_sq, eval_cp, mate_in, lines, legal_moves, opening, turn }]
  const [exploreIdx, setExploreIdx] = useState(0);
  const [exploreSelectedSq, setExploreSelectedSq] = useState(null);
  const [exploreLoading, setExploreLoading] = useState(false);
  const [exploreError, setExploreError] = useState("");

  // State untuk Mode Bermain Melawan Stockfish (Play vs AI)
  const AI_LEVELS = [
    { id: "lvl1", label: "Pemula (~800 Elo)", elo: 800, skill: 1, depth: 3, time: 0.15 },
    { id: "lvl2", label: "Santai (~1100 Elo)", elo: 1100, skill: 4, depth: 5, time: 0.2 },
    { id: "lvl3", label: "Menengah (~1400 Elo)", elo: 1400, skill: null, depth: 8, time: 0.25 },
    { id: "lvl4", label: "Kuat (~1750 Elo)", elo: 1750, skill: null, depth: 11, time: 0.35 },
    { id: "lvl5", label: "Master (~2200 Elo)", elo: 2200, skill: null, depth: 14, time: 0.45 },
    { id: "lvl6", label: "Grandmaster (Maksimal)", elo: 3200, skill: 20, depth: 16, time: 0.6 },
  ];
  const [playLevelId, setPlayLevelId] = useState("lvl3");
  const [playUserColor, setPlayUserColor] = useState("white"); // "white" | "black"
  const [playHistory, setPlayHistory] = useState([]); // [{ fen, san, from_sq, to_sq, eval_cp, legal_moves, turn, is_game_over, result, termination_reason }]
  const [playSelectedSq, setPlaySelectedSq] = useState(null);
  const [playLoading, setPlayLoading] = useState(false);
  const [playError, setPlayError] = useState("");
  const [playHintArrow, setPlayHintArrow] = useState(null);
  const [playResigned, setPlayResigned] = useState(false);

  // State untuk Drag-and-Drop ala Chess.com & Modal Pilih Promosi Pion
  const [dragState, setDragState] = useState(null); // { fromSq, piece, startX, startY, curX, curY, isDragging, hoverSq }
  const [pendingPromotion, setPendingPromotion] = useState(null); // { mode: "play"|"explore", color: "white"|"black", candidates, viaDrag }
  const boardRef = useRef(null);
  const suppressClickRef = useRef(false);

  const canvasRef = useRef(null);
  const activeMoveRef = useRef(null);
  const ttsAudioRef = useRef(null);
  const ttsAudioUrlRef = useRef(null);
  const ttsAbortRef = useRef(null);
  const ttsRequestIdRef = useRef(0);

  const stopCoachTts = () => {
    ttsRequestIdRef.current += 1;
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.src = "";
      ttsAudioRef.current = null;
    }
    if (ttsAudioUrlRef.current) {
      URL.revokeObjectURL(ttsAudioUrlRef.current);
      ttsAudioUrlRef.current = null;
    }
    setTtsLoading(false);
    setTtsPlaying(false);
  };

  const buildCoachSpeechText = (move) => {
    if (!move) return "";
    const side = move.color === "black" ? "Hitam" : "Putih";
    const sanText = move.san || "";
    const commentText = move.comment || "";
    return `Langkah ${move.move_number} ${side}, ${sanText}. ${commentText}`.trim();
  };

  const speakCoachText = async (text) => {
    const cleanText = (text || "").trim();
    if (!cleanText) return;
    stopCoachTts();

    const reqId = ttsRequestIdRef.current;
    const controller = new AbortController();
    ttsAbortRef.current = controller;
    setTtsLoading(true);

    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: cleanText, speed: 1.05 }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error("Gagal memuat suara TTS.");
      const blob = await res.blob();
      if (ttsRequestIdRef.current !== reqId) return;

      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      ttsAudioUrlRef.current = url;
      ttsAudioRef.current = audio;

      audio.onended = () => {
        if (ttsRequestIdRef.current === reqId) {
          setTtsPlaying(false);
          if (ttsAudioUrlRef.current === url) {
            URL.revokeObjectURL(url);
            ttsAudioUrlRef.current = null;
          }
          ttsAudioRef.current = null;
        }
      };
      audio.onerror = () => {
        if (ttsRequestIdRef.current === reqId) {
          setTtsPlaying(false);
        }
      };

      setTtsLoading(false);
      setTtsPlaying(true);
      await audio.play();
    } catch (err) {
      if (ttsRequestIdRef.current === reqId) {
        setTtsLoading(false);
        setTtsPlaying(false);
      }
    }
  };

  const estimatedPlies = useMemo(() => countPgnPlies(pgn), [pgn]);
  const getEstimatedSeconds = (d, plies = estimatedPlies) => {
    const cfg = DEPTH_CONFIG[d] || { secPerPly: 0.1 };
    return Math.max(2, Math.round(plies * cfg.secPerPly));
  };

  // Timer saat loading analisis berjalan
  useEffect(() => {
    if (!loading) {
      setElapsedSec(0);
      return;
    }
    const t0 = Date.now();
    const iv = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - t0) / 1000));
    }, 500);
    return () => clearInterval(iv);
  }, [loading]);

  const runAnalysis = async (pgnToAnalyze = pgn, depthToUse = depth) => {
    const plies = countPgnPlies(pgnToAnalyze);
    const cfg = DEPTH_CONFIG[depthToUse] || { timeLimit: 0.2, secPerPly: 0.1 };
    setEstTotalSec(Math.max(2, Math.round(plies * cfg.secPerPly)));
    setLoading(true);
    setAnalysisProgress({ ply: 0, total: plies, san: "...", move_number: 1, color: "white" });
    setError("");
    setAutoPlay(false);
    try {
      const res = await fetch("/api/analyze/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pgn: pgnToAnalyze,
          depth: Number(depthToUse),
          time_limit: cfg.timeLimit,
        }),
      });
      if (!res.ok) {
        let msg = res.statusText;
        try {
          const errBody = await res.json();
          msg = errBody.detail || msg;
        } catch (e) {}
        throw new Error(msg);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let finalResult = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";
        for (const chunk of parts) {
          const dataLine = chunk
            .split("\n")
            .find((l) => l.startsWith("data: "));
          if (!dataLine) continue;
          const payload = JSON.parse(dataLine.slice(6));
          if (payload.type === "progress") {
            setAnalysisProgress(payload);
          } else if (payload.type === "error") {
            throw new Error(payload.detail || "Gagal menganalisis PGN");
          } else if (payload.type === "done") {
            finalResult = payload.result;
          }
        }
      }

      if (!finalResult) throw new Error("Tidak ada hasil yang diterima dari server.");

      setData(finalResult);
      setCurPly(0);
      setExploreStack([]);
      setExploreIdx(0);
      setSolvedPlies({});
      setViewMode("analyze");
      setActiveTab("moves");

      // Simpan otomatis ke Riwayat Lokal (localStorage) agar tidak hilang saat refresh
      const newEntry = {
        id: `${Date.now()}`,
        savedAt: new Date().toLocaleString("id-ID", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        depth: Number(depthToUse),
        pgn: pgnToAnalyze,
        data: finalResult,
      };
      setSavedHistory((prev) => {
        const filtered = prev.filter((item) => item.pgn !== pgnToAnalyze || item.depth !== Number(depthToUse));
        return persistSavedHistory([newEntry, ...filtered]);
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      setAnalysisProgress(null);
    }
  };

  const openSavedAnalysis = (entry) => {
    if (!entry || !entry.data) return;
    setPgn(entry.pgn || "");
    setDepth(entry.depth || 14);
    setData(entry.data);
    setCurPly(0);
    setExploreStack([]);
    setExploreIdx(0);
    setSolvedPlies({});
    setViewMode("analyze");
    setActiveTab("moves");
  };

  const deleteSavedEntry = (id) => {
    setSavedHistory((prev) => persistSavedHistory(prev.filter((x) => x.id !== id)));
  };

  const copyAnnotatedPgn = async () => {
    if (!data) return;
    const text = buildAnnotatedPgn(data, pgn);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPgnMsg(true);
      setTimeout(() => setCopiedPgnMsg(false), 2200);
    } catch (e) {}
  };

  const downloadAnnotatedPgn = () => {
    if (!data) return;
    const text = buildAnnotatedPgn(data, pgn);
    const blob = new Blob([text], { type: "application/x-chess-pgn;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = `${data.white || "white"}_vs_${data.black || "black"}_analisis.pgn`.replace(/[^a-zA-Z0-9._-]/g, "_");
    a.href = url;
    a.download = safeName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const fetchOnlineGames = async () => {
    const uname = importUsername.trim();
    if (!uname) {
      setImportError("Masukkan username terlebih dahulu.");
      return;
    }
    setImportLoading(true);
    setImportError("");
    try {
      const res = await fetch(
        `/api/games/fetch?platform=${encodeURIComponent(importPlatform)}&username=${encodeURIComponent(uname)}&limit=20`
      );
      const body = await res.json();
      if (!res.ok) throw new Error(body.detail || res.statusText);
      setImportedGames(body.games || []);
    } catch (e) {
      setImportError(e.message);
      setImportedGames(null);
    } finally {
      setImportLoading(false);
    }
  };

  // Keyboard navigation (Left / Right / Up / Down / F)
  useEffect(() => {
    const onKey = (e) => {
      if (["TEXTAREA", "INPUT", "SELECT"].includes(e.target.tagName)) return;
      if (e.key.toLowerCase() === "f" && viewMode !== "dashboard") {
        setFlipped((f) => !f);
        return;
      }
      if (viewMode !== "analyze" || !data) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setAutoPlay(false);
        setCurPly((p) => Math.max(0, p - 1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setAutoPlay(false);
        setCurPly((p) => Math.min(data.moves.length, p + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setAutoPlay(false);
        setCurPly(0);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setAutoPlay(false);
        setCurPly(data.moves.length);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [data, viewMode]);

  // AutoPlay timer
  useEffect(() => {
    if (!autoPlay || !data) return;
    if (curPly >= data.moves.length) {
      setAutoPlay(false);
      return;
    }
    const timer = setTimeout(() => {
      setCurPly((p) => Math.min(data.moves.length, p + 1));
    }, 900);
    return () => clearTimeout(timer);
  }, [autoPlay, curPly, data]);

  // Auto-scroll active move into view
  useEffect(() => {
    if (activeMoveRef.current) {
      activeMoveRef.current.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [curPly]);

  // Draw Evaluation Graph
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !data || !data.moves.length) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = "#201f1c";
    ctx.fillRect(0, 0, w, h);

    const n = data.moves.length;
    // Area Fill for White advantage
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    data.moves.forEach((m, i) => {
      const x = ((i + 1) / n) * w;
      const pct = evalWhitePercent(m.eval_cp);
      const y = h - (pct / 100) * h;
      ctx.lineTo(x, y);
    });
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = "rgba(235, 236, 208, 0.25)";
    ctx.fill();

    // Midline
    ctx.strokeStyle = "#555";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    // Eval curve line
    ctx.strokeStyle = "#81b64c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    data.moves.forEach((m, i) => {
      const x = ((i + 1) / n) * w;
      const pct = evalWhitePercent(m.eval_cp);
      const y = h - (pct / 100) * h;
      ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Current ply indicator
    if (curPly > 0) {
      const x = (curPly / n) * w;
      ctx.strokeStyle = "#f5f682";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  }, [data, curPly]);

  const currentMove = data && curPly > 0 ? data.moves[curPly - 1] : null;

  // Daftar semua langkah Mistake (?) dan Blunder (??) untuk mode Latihan
  const puzzles = useMemo(() => {
    if (!data || !data.moves) return [];
    return data.moves.filter(
      (m) =>
        (m.label === "blunder" || m.label === "mistake") &&
        m.best_from_sq &&
        m.best_to_sq &&
        m.best_move !== m.san &&
        (puzzleSideFilter === "all" || m.color === puzzleSideFilter)
    );
  }, [data, puzzleSideFilter]);

  const activePuzzle =
    activeTab === "puzzles" && puzzles.length > 0
      ? puzzles[Math.min(puzzleIdx, puzzles.length - 1)]
      : null;

  const loadPuzzleAt = (idx) => {
    setPuzzleIdx(idx);
    setPuzzleSelectedSq(null);
    setPuzzleWrongSq(null);
    setPuzzleHintLevel(0);
    setPuzzleState("prompt");
  };

  useEffect(() => {
    loadPuzzleAt(0);
  }, [data, puzzleSideFilter]);

  const activeExploreNode =
    activeTab === "explore" && exploreStack.length > 0
      ? exploreStack[Math.min(exploreIdx, exploreStack.length - 1)]
      : null;

  const startExploreFromFen = async (baseFen, baseLabel = "Posisi Awal") => {
    setViewMode("explore");
    setActiveTab("explore");
    setExploreSelectedSq(null);
    setExploreError("");
    setExploreLoading(true);
    try {
      const res = await fetch("/api/explore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fen: baseFen, depth: 15, multipv: 3, time_limit: 0.45 }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.detail || res.statusText);
      const node = {
        ...body,
        san: baseLabel,
        from_sq: null,
        to_sq: null,
      };
      setExploreStack([node]);
      setExploreIdx(0);
    } catch (e) {
      setExploreError(e.message);
    } finally {
      setExploreLoading(false);
    }
  };

  const playExploreMove = async (moveUci, viaDrag = false) => {
    if (!activeExploreNode || exploreLoading) return;
    const baseNode = activeExploreNode;
    const matchedMove = (baseNode.legal_moves || []).find((m) => m.uci === moveUci);
    const sanHint = matchedMove?.san || moveUci;
    const fromSq = matchedMove?.from_sq || moveUci.slice(0, 2);
    const toSq = matchedMove?.to_sq || moveUci.slice(2, 4);

    // Penempatan optimis langsung agar bidak tidak menghilang/berkedip saat dilepas
    const optimisticFen = applyUciToFen(baseNode.fen, moveUci);
    const optimisticNode = {
      ...baseNode,
      fen: optimisticFen,
      san: sanHint,
      from_sq: fromSq,
      to_sq: toSq,
      turn: baseNode.turn === "white" ? "black" : "white",
      legal_moves: [],
      skipGlide: viaDrag,
      isOptimistic: true,
    };

    const sliced = exploreStack.slice(0, exploreIdx + 1);
    const targetIdx = sliced.length;
    setExploreStack([...sliced, optimisticNode]);
    setExploreIdx(targetIdx);
    setExploreSelectedSq(null);
    setExploreError("");
    setExploreLoading(true);

    if (soundEnabled) {
      if (sanHint.includes("#")) playChessSound("gameover");
      else if (sanHint.includes("+")) playChessSound("check");
      else if (sanHint.startsWith("O-O")) playChessSound("castle");
      else if (sanHint.includes("x")) playChessSound("capture");
      else playChessSound("move");
    }

    try {
      const res = await fetch("/api/explore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fen: baseNode.fen,
          move_uci: moveUci,
          depth: 15,
          multipv: 3,
          time_limit: 0.45,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.detail || res.statusText);

      const finalNode = {
        ...body,
        san: body.played?.san || sanHint,
        from_sq: body.played?.from_sq || fromSq,
        to_sq: body.played?.to_sq || toSq,
        skipGlide: viaDrag,
      };
      setExploreStack((prev) => {
        const copy = [...prev];
        if (copy[targetIdx]) copy[targetIdx] = finalNode;
        return copy;
      });
    } catch (e) {
      setExploreError(e.message);
      setExploreStack(sliced);
      setExploreIdx(Math.max(0, targetIdx - 1));
    } finally {
      setExploreLoading(false);
    }
  };

  const activeExploreLegalTargets = useMemo(() => {
    if (!activeExploreNode || !exploreSelectedSq || !activeExploreNode.legal_moves) return new Set();
    const set = new Set();
    for (const m of activeExploreNode.legal_moves) {
      if (m.from_sq === exploreSelectedSq) set.add(m.to_sq);
    }
    return set;
  }, [activeExploreNode, exploreSelectedSq]);

  const handleExploreSquareClick = (sqName, piece) => {
    if (!activeExploreNode || exploreLoading || activeExploreNode.is_game_over) return;
    const isWhiteTurn = activeExploreNode.turn === "white";
    const isOwnPiece =
      piece && (isWhiteTurn ? piece === piece.toUpperCase() : piece === piece.toLowerCase());

    if (exploreSelectedSq && activeExploreLegalTargets.has(sqName)) {
      const candidates = activeExploreNode.legal_moves.filter(
        (m) => m.from_sq === exploreSelectedSq && m.to_sq === sqName
      );
      if (candidates.length > 0) {
        if (candidates.length > 1 && candidates.some((c) => c.promotion)) {
          setPendingPromotion({
            mode: "explore",
            color: activeExploreNode.turn,
            candidates,
            viaDrag: false,
          });
        } else {
          playExploreMove(candidates[0].uci, false);
        }
        return;
      }
    }

    if (sqName === exploreSelectedSq) {
      setExploreSelectedSq(null);
      return;
    }

    if (isOwnPiece) {
      setExploreSelectedSq(sqName);
    } else {
      setExploreSelectedSq(null);
    }
  };

  const activePlayNode =
    activeTab === "play" && playHistory.length > 0
      ? playHistory[playHistory.length - 1]
      : null;

  const activeLevelObj = AI_LEVELS.find((l) => l.id === playLevelId) || AI_LEVELS[2];

  const startPlayGame = async (startFen = START_FEN, chosenColor = playUserColor, lvlId = playLevelId) => {
    const lvl = AI_LEVELS.find((l) => l.id === lvlId) || AI_LEVELS[2];
    setViewMode("play");
    setActiveTab("play");
    setPlayUserColor(chosenColor);
    setFlipped(chosenColor === "black");
    setPlaySelectedSq(null);
    setPlayHintArrow(null);
    setPlayResigned(false);
    setPlayError("");
    setPlayLoading(true);
    try {
      const fenTurn = startFen.split(" ")[1] === "b" ? "black" : "white";
      if (fenTurn === chosenColor) {
        // Giliran pemain duluan: gunakan /api/explore untuk dapatkan legal_moves & evaluasi awal
        const res = await fetch("/api/explore", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fen: startFen, depth: 10, multipv: 1, time_limit: 0.18 }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.detail || res.statusText);
        setPlayHistory([{
          fen: body.fen,
          san: null,
          from_sq: null,
          to_sq: null,
          eval_cp: body.eval_cp,
          legal_moves: body.legal_moves,
          turn: body.turn,
          is_game_over: body.is_game_over,
          result: body.result || "*",
          termination_reason: null,
          startFen,
        }]);
      } else {
        // Giliran AI duluan: minta Stockfish langsung melangkah
        const res = await fetch("/api/play", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fen: startFen,
            player_move_uci: null,
            elo: lvl.elo,
            skill_level: lvl.skill,
            depth: lvl.depth,
            time_limit: lvl.time,
          }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.detail || res.statusText);
        if (soundEnabled && body.ai_move) playChessSound("move");
        setPlayHistory([
          { fen: startFen, san: null, from_sq: null, to_sq: null, eval_cp: 20, legal_moves: [], turn: fenTurn, startFen },
          {
            fen: body.fen,
            san: body.ai_move?.san || null,
            from_sq: body.ai_move?.from_sq || null,
            to_sq: body.ai_move?.to_sq || null,
            eval_cp: body.eval_cp,
            legal_moves: body.legal_moves,
            turn: body.turn,
            is_game_over: body.is_game_over,
            result: body.result,
            termination_reason: body.termination_reason,
          },
        ]);
      }
    } catch (e) {
      setPlayError(e.message);
    } finally {
      setPlayLoading(false);
    }
  };

  const playUserMoveVsAi = async (moveUci, viaDrag = false) => {
    if (!activePlayNode || playLoading || activePlayNode.is_game_over || playResigned) return;
    if (activePlayNode.turn !== playUserColor) return;

    const baseFen = activePlayNode.fen;
    const matchedMove = (activePlayNode.legal_moves || []).find((m) => m.uci === moveUci);
    const sanHint = matchedMove?.san || moveUci;
    const fromSq = matchedMove?.from_sq || moveUci.slice(0, 2);
    const toSq = matchedMove?.to_sq || moveUci.slice(2, 4);
    const oppColor = playUserColor === "white" ? "black" : "white";

    // 1) Langsung tempatkan bidak pemain secara instan di papan agar tidak berkedip/menghilang
    const optimisticFen = applyUciToFen(baseFen, moveUci);
    const playerEntryIdx = playHistory.length;
    const optimisticPlayerEntry = {
      fen: optimisticFen,
      san: sanHint,
      from_sq: fromSq,
      to_sq: toSq,
      eval_cp: activePlayNode.eval_cp,
      legal_moves: [],
      turn: oppColor,
      is_game_over: false,
      result: "*",
      termination_reason: null,
      skipGlide: viaDrag,
      isOptimistic: true,
    };

    setPlayHistory((prev) => [...prev, optimisticPlayerEntry]);
    setPlaySelectedSq(null);
    setPlayHintArrow(null);
    setPlayError("");
    setPlayLoading(true);

    // Bunyikan suara langkah pemain seketika saat bidak ditaruh
    if (soundEnabled) {
      if (sanHint.includes("#")) playChessSound("gameover");
      else if (sanHint.includes("+")) playChessSound("check");
      else if (sanHint.startsWith("O-O")) playChessSound("castle");
      else if (sanHint.includes("x")) playChessSound("capture");
      else playChessSound("move");
    }

    const tMoveStart = Date.now();

    try {
      const res = await fetch("/api/play", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fen: baseFen,
          player_move_uci: moveUci,
          elo: activeLevelObj.elo,
          skill_level: activeLevelObj.skill,
          depth: activeLevelObj.depth,
          time_limit: activeLevelObj.time,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.detail || res.statusText);

      // Sinkronkan entri pemain dengan data akurat dari server tanpa memutar ulang animasi
      if (body.player_move) {
        const finalizedPlayerEntry = {
          fen: body.fen_after_player || body.fen,
          san: body.player_move.san,
          from_sq: body.player_move.from_sq,
          to_sq: body.player_move.to_sq,
          eval_cp: body.eval_cp,
          legal_moves: body.ai_move ? [] : body.legal_moves,
          turn: body.ai_move ? oppColor : body.turn,
          is_game_over: !body.ai_move && body.is_game_over,
          result: !body.ai_move ? body.result : "*",
          termination_reason: !body.ai_move ? body.termination_reason : null,
          skipGlide: true,
        };
        setPlayHistory((prev) => {
          const copy = [...prev];
          if (copy[playerEntryIdx]) copy[playerEntryIdx] = finalizedPlayerEntry;
          return copy;
        });
      }

      if (!body.ai_move && body.is_game_over && soundEnabled && !sanHint.includes("#")) {
        playChessSound("gameover");
      }

      if (body.ai_move) {
        // Beri jeda alami (~550ms sejak langkah pemain) agar langkah pemain terlihat jelas sebelum bot membalas
        const elapsed = Date.now() - tMoveStart;
        const minPause = 550;
        if (elapsed < minPause) {
          await new Promise((r) => setTimeout(r, minPause - elapsed));
        }

        const aiEntry = {
          fen: body.fen,
          san: body.ai_move.san,
          from_sq: body.ai_move.from_sq,
          to_sq: body.ai_move.to_sq,
          eval_cp: body.eval_cp,
          legal_moves: body.legal_moves,
          turn: body.turn,
          is_game_over: body.is_game_over,
          result: body.result,
          termination_reason: body.termination_reason,
          skipGlide: false,
        };
        setPlayHistory((prev) => [...prev, aiEntry]);
        if (soundEnabled) {
          const sa = body.ai_move.san || "";
          if (body.is_game_over || sa.includes("#")) playChessSound("gameover");
          else if (sa.includes("+")) playChessSound("check");
          else if (sa.startsWith("O-O")) playChessSound("castle");
          else if (sa.includes("x")) playChessSound("capture");
          else playChessSound("move");
        }
      }
    } catch (e) {
      setPlayError(e.message);
      setPlayHistory((prev) => prev.slice(0, playerEntryIdx));
    } finally {
      setPlayLoading(false);
    }
  };

  const requestPlayHint = async () => {
    if (!activePlayNode || playLoading || activePlayNode.is_game_over) return;
    setPlayLoading(true);
    try {
      const res = await fetch("/api/explore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fen: activePlayNode.fen, depth: 14, multipv: 1, time_limit: 0.35 }),
      });
      const body = await res.json();
      if (res.ok && body.lines?.[0]?.first_from_sq) {
        setPlayHintArrow(body.lines[0]);
      }
    } catch (e) {} finally {
      setPlayLoading(false);
    }
  };

  const activePlayLegalTargets = useMemo(() => {
    if (!activePlayNode || !playSelectedSq || !activePlayNode.legal_moves) return new Set();
    const set = new Set();
    for (const m of activePlayNode.legal_moves) {
      if (m.from_sq === playSelectedSq) set.add(m.to_sq);
    }
    return set;
  }, [activePlayNode, playSelectedSq]);

  const handlePlaySquareClick = (sqName, piece) => {
    if (!activePlayNode || playLoading || activePlayNode.is_game_over || playResigned) return;
    if (activePlayNode.turn !== playUserColor) return;
    const isWhiteUser = playUserColor === "white";
    const isOwnPiece =
      piece && (isWhiteUser ? piece === piece.toUpperCase() : piece === piece.toLowerCase());

    if (playSelectedSq && activePlayLegalTargets.has(sqName)) {
      const candidates = activePlayNode.legal_moves.filter(
        (m) => m.from_sq === playSelectedSq && m.to_sq === sqName
      );
      if (candidates.length > 0) {
        if (candidates.length > 1 && candidates.some((c) => c.promotion)) {
          setPendingPromotion({
            mode: "play",
            color: playUserColor,
            candidates,
            viaDrag: false,
          });
        } else {
          playUserMoveVsAi(candidates[0].uci, false);
        }
        return;
      }
    }

    if (sqName === playSelectedSq) {
      setPlaySelectedSq(null);
      return;
    }

    if (isOwnPiece) setPlaySelectedSq(sqName);
    else setPlaySelectedSq(null);
  };

  // Bersihkan pratinjau pembukaan secara otomatis saat pengguna keluar dari tab Kamus Pembukaan
  useEffect(() => {
    if (viewMode !== "explore" || activeTab !== "openings") {
      if (previewFen) setPreviewFen(null);
      if (previewTitle) setPreviewTitle("");
    }
  }, [viewMode, activeTab]);

  const currentFen = useMemo(() => {
    if (activePlayNode) {
      return activePlayNode.fen;
    }
    if (activeExploreNode) {
      return activeExploreNode.fen;
    }
    if (activePuzzle) {
      if (puzzleState === "solved" && activePuzzle.best_after_fen) {
        return activePuzzle.best_after_fen;
      }
      if (activePuzzle.fen_before) return activePuzzle.fen_before;
      const prevIdx = activePuzzle.ply - 2;
      return prevIdx >= 0 && data?.moves?.[prevIdx] ? data.moves[prevIdx].fen : START_FEN;
    }
    if (viewMode === "explore" && activeTab === "openings" && previewFen) {
      return previewFen;
    }
    return currentMove ? currentMove.fen : START_FEN;
  }, [activePlayNode, activeExploreNode, activePuzzle, puzzleState, viewMode, activeTab, previewFen, currentMove, data]);

  const boardMatrix = useMemo(() => parseFenBoard(currentFen), [currentFen]);
  const capturedInfo = useMemo(() => getCapturedAndMaterial(currentFen), [currentFen]);
  const currentEvalCp = activePlayNode
    ? activePlayNode.eval_cp ?? 0
    : activeExploreNode
    ? activeExploreNode.eval_cp ?? 0
    : activePuzzle
    ? puzzleState === "solved"
      ? activePuzzle.eval_before_cp ?? 0
      : activePuzzle.eval_before_cp ?? currentMove?.eval_cp ?? 0
    : currentMove
    ? currentMove.eval_cp
    : 20;

  // --- DRAG AND DROP HANDLERS (Chess.com style) ---
  const isInteractiveBoard = Boolean(activeExploreNode || activePuzzle || activePlayNode);

  const clientXYToSquare = (clientX, clientY) => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;
    if (relX < 0 || relY < 0 || relX > rect.width || relY > rect.height) return null;
    const visualCol = Math.min(7, Math.max(0, Math.floor((relX / rect.width) * 8)));
    const visualRow = Math.min(7, Math.max(0, Math.floor((relY / rect.height) * 8)));
    const fIdx = flipped ? 7 - visualCol : visualCol;
    const rIdx = flipped ? 7 - visualRow : visualRow;
    const FILES_LIST = ["a", "b", "c", "d", "e", "f", "g", "h"];
    return `${FILES_LIST[fIdx]}${8 - rIdx}`;
  };

  const canDragPiece = (piece) => {
    if (!piece) return false;
    const isPieceWhite = piece === piece.toUpperCase();
    if (activePlayNode) {
      if (playLoading || activePlayNode.is_game_over || playResigned) return false;
      if (activePlayNode.turn !== playUserColor) return false;
      return isPieceWhite === (playUserColor === "white");
    }
    if (activeExploreNode) {
      if (exploreLoading || activeExploreNode.is_game_over) return false;
      return isPieceWhite === (activeExploreNode.turn === "white");
    }
    if (activePuzzle) {
      if (puzzleState === "solved") return false;
      return isPieceWhite === (activePuzzle.color === "white");
    }
    return false;
  };

  const attemptDropMove = (fromSq, toSq) => {
    if (activePlayNode) {
      const candidates = (activePlayNode.legal_moves || []).filter(
        (m) => m.from_sq === fromSq && m.to_sq === toSq
      );
      if (candidates.length > 0) {
        if (candidates.length > 1 && candidates.some((c) => c.promotion)) {
          setPendingPromotion({
            mode: "play",
            color: playUserColor,
            candidates,
            viaDrag: true,
          });
        } else {
          playUserMoveVsAi(candidates[0].uci, true);
        }
      }
      return;
    }
    if (activeExploreNode) {
      const candidates = (activeExploreNode.legal_moves || []).filter(
        (m) => m.from_sq === fromSq && m.to_sq === toSq
      );
      if (candidates.length > 0) {
        if (candidates.length > 1 && candidates.some((c) => c.promotion)) {
          setPendingPromotion({
            mode: "explore",
            color: activeExploreNode.turn,
            candidates,
            viaDrag: true,
          });
        } else {
          playExploreMove(candidates[0].uci, true);
        }
      }
      return;
    }
    if (activePuzzle) {
      if (fromSq === activePuzzle.best_from_sq && toSq === activePuzzle.best_to_sq) {
        setPuzzleState("solved");
        setPuzzleSelectedSq(null);
        setPuzzleWrongSq(null);
        setSolvedPlies((prev) => ({ ...prev, [activePuzzle.ply]: true }));
        if (soundEnabled) playChessSound("correct");
      } else {
        setPuzzleState("wrong");
        setPuzzleWrongSq(toSq);
        setPuzzleSelectedSq(null);
        if (soundEnabled) playChessSound("wrong");
      }
    }
  };

  const handleBoardPointerDown = (e, sqName, piece) => {
    if (!canDragPiece(piece)) return;
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();

    let wasAlreadySelected = false;
    if (activePlayNode) {
      wasAlreadySelected = playSelectedSq === sqName;
      setPlaySelectedSq(sqName);
    } else if (activeExploreNode) {
      wasAlreadySelected = exploreSelectedSq === sqName;
      setExploreSelectedSq(sqName);
    } else if (activePuzzle) {
      wasAlreadySelected = puzzleSelectedSq === sqName;
      setPuzzleSelectedSq(sqName);
      setPuzzleWrongSq(null);
    }

    setDragState({
      fromSq: sqName,
      piece,
      wasAlreadySelected,
      startX: e.clientX,
      startY: e.clientY,
      curX: e.clientX,
      curY: e.clientY,
      isDragging: false,
      hoverSq: sqName,
    });
  };

  useEffect(() => {
    if (!dragState) return;
    const onMove = (e) => {
      const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
      const hoverSq = clientXYToSquare(e.clientX, e.clientY);
      setDragState((prev) =>
        prev
          ? {
              ...prev,
              curX: e.clientX,
              curY: e.clientY,
              isDragging: prev.isDragging || dist > 5,
              hoverSq,
            }
          : null
      );
    };
    const onUp = (e) => {
      // Selalu tahan onClick sejenak setelah interaksi bidak agar klik tunggal tidak langsung membatalkan pilihan
      suppressClickRef.current = true;
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);

      if (dragState.isDragging) {
        const targetSq = clientXYToSquare(e.clientX, e.clientY);
        if (targetSq && targetSq !== dragState.fromSq) {
          attemptDropMove(dragState.fromSq, targetSq);
        }
      } else if (dragState.wasAlreadySelected) {
        // Klik kedua pada bidak yang sama -> batalkan pilihan
        if (activePlayNode) setPlaySelectedSq(null);
        else if (activeExploreNode) setExploreSelectedSq(null);
        else if (activePuzzle) setPuzzleSelectedSq(null);
      }
      setDragState(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [dragState, flipped, activePlayNode, activeExploreNode, activePuzzle]);
  const whitePct = evalWhitePercent(currentEvalCp);

  const handlePuzzleSquareClick = (sqName, piece) => {
    if (!activePuzzle || puzzleState === "solved") return;
    const isWhiteTurn = activePuzzle.color === "white";
    const isOwnPiece =
      piece && (isWhiteTurn ? piece === piece.toUpperCase() : piece === piece.toLowerCase());

    if (!puzzleSelectedSq) {
      if (isOwnPiece) {
        setPuzzleSelectedSq(sqName);
        setPuzzleWrongSq(null);
      }
      return;
    }

    if (sqName === puzzleSelectedSq) {
      setPuzzleSelectedSq(null);
      return;
    }

    if (isOwnPiece) {
      setPuzzleSelectedSq(sqName);
      setPuzzleWrongSq(null);
      return;
    }

    // Cek apakah tebakan (from -> to) sama dengan langkah terbaik Stockfish
    if (
      puzzleSelectedSq === activePuzzle.best_from_sq &&
      sqName === activePuzzle.best_to_sq
    ) {
      setPuzzleState("solved");
      setPuzzleSelectedSq(null);
      setPuzzleWrongSq(null);
      setSolvedPlies((prev) => ({ ...prev, [activePuzzle.ply]: true }));
      if (soundEnabled) playChessSound("correct");
    } else {
      setPuzzleState("wrong");
      setPuzzleWrongSq(sqName);
      setPuzzleSelectedSq(null);
      if (soundEnabled) playChessSound("wrong");
    }
  };

  // Mainkan efek suara catur setiap kali curPly berpindah di mode analisis
  useEffect(() => {
    if (!soundEnabled || viewMode !== "analyze" || activeTab === "puzzles" || !data || curPly <= 0) return;
    const m = data.moves[curPly - 1];
    if (!m) return;
    const san = m.san || "";
    if (san.includes("#") || curPly === data.moves.length) {
      playChessSound("gameover");
    } else if (san.includes("+")) {
      playChessSound("check");
    } else if (san.startsWith("O-O")) {
      playChessSound("castle");
    } else if (san.includes("x")) {
      playChessSound("capture");
    } else {
      playChessSound("move");
    }
  }, [curPly, data, soundEnabled, activeTab]);

  // Bacakan komentar Pelatih AI otomatis menggunakan Piper TTS Bahasa Indonesia jika aktif
  useEffect(() => {
    if (!ttsEnabled || viewMode !== "analyze" || activeTab !== "moves" || !data || curPly <= 0) {
      stopCoachTts();
      return;
    }
    const m = data.moves[curPly - 1];
    if (!m || !m.comment) {
      stopCoachTts();
      return;
    }
    speakCoachText(buildCoachSpeechText(m));
  }, [curPly, data, ttsEnabled, viewMode, activeTab]);

  // Fetch kelanjutan buku pembukaan lokal & statistik Master Lichess setiap kali posisi FEN berubah
  useEffect(() => {
    let ignore = false;
    fetch(`/api/openings/explore?fen=${encodeURIComponent(currentFen)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (!ignore && res) setLocalExplorer(res);
      })
      .catch(() => {});

    // Opsional: ambil statistik menang/seri/kalah Grandmaster dari Lichess Opening Explorer
    fetch(`https://explorer.lichess.ovh/masters?fen=${encodeURIComponent(currentFen)}&moves=6`)
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (!ignore && res && Array.isArray(res.moves)) setMasterStats(res);
      })
      .catch(() => {
        if (!ignore) setMasterStats(null);
      });

    return () => {
      ignore = true;
    };
  }, [currentFen]);

  // Fetch katalog pencarian pembukaan (3.865 variasi) saat kata kunci atau filter ECO berubah
  useEffect(() => {
    let ignore = false;
    const timer = setTimeout(() => {
      fetch(
        `/api/openings/search?q=${encodeURIComponent(opQuery)}&eco=${encodeURIComponent(
          opEcoFilter
        )}&limit=60`
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => {
          if (!ignore && res) setOpCatalog(res);
        })
        .catch(() => {});
    }, 180);
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [opQuery, opEcoFilter]);

  // Pair moves into rows: [{ moveNumber: 1, white: m0, black: m1 }, ...]
  const moveRows = useMemo(() => {
    if (!data) return [];
    const rows = [];
    for (let i = 0; i < data.moves.length; i += 2) {
      rows.push({
        moveNumber: i / 2 + 1,
        white: data.moves[i],
        black: data.moves[i + 1] || null,
      });
    }
    return rows;
  }, [data]);

  // Calculate active clocks for White and Black up to curPly
  const { whiteClock, blackClock } = useMemo(() => {
    const defClock = data?.initial_clock || "10:00";
    if (!data || curPly === 0) return { whiteClock: defClock, blackClock: defClock };
    let wClk = defClock;
    let bClk = defClock;
    for (let i = 0; i < curPly; i++) {
      const m = data.moves[i];
      if (m.clock) {
        if (m.color === "white") wClk = m.clock;
        else bClk = m.clock;
      }
    }
    return { whiteClock: wClk, blackClock: bClk };
  }, [data, curPly]);

  // Top & Bottom player depending on board orientation
  // When flipped === true -> Hitam di bawah, Putih di atas
  const topColor = flipped ? "white" : "black";
  const bottomColor = flipped ? "black" : "white";

  const renderPlayerBar = (color) => {
    const isWhite = color === "white";
    const isPlayMode = viewMode === "play" && Boolean(activePlayNode);
    const isExploreMode = viewMode === "explore";
    const isUserInPlay = isPlayMode && color === playUserColor;
    const name = isPlayMode
      ? isUserInPlay
        ? "Kamu (Pemain)"
        : `🤖 Stockfish AI (${activeLevelObj.label.split(" ")[0]})`
      : isExploreMode
      ? isWhite
        ? "Eksplorasi — Putih"
        : "Eksplorasi — Hitam"
      : data
      ? isWhite
        ? data.white
        : data.black
      : isWhite
      ? "Pemain Putih"
      : "Pemain Hitam";
    const elo = isPlayMode
      ? isUserInPlay
        ? null
        : activeLevelObj.elo >= 3000
        ? "3200+"
        : activeLevelObj.elo
      : !isExploreMode && data
      ? isWhite
        ? data.white_elo
        : data.black_elo
      : null;
    const acc = !isPlayMode && !isExploreMode ? data?.accuracy?.[color] : null;
    const clock = isPlayMode || isExploreMode ? "∞" : isWhite ? whiteClock : blackClock;
    const isTurn = isPlayMode
      ? activePlayNode.turn === color && !activePlayNode.is_game_over
      : isExploreMode
      ? (activeExploreNode?.turn || "white") === color
      : (curPly % 2 === 0 && isWhite) || (curPly % 2 === 1 && !isWhite);
    const capData = capturedInfo[color];

    // Badge Menang / Kalah / Seri pada kartu pemain
    let resBadge = null;
    if (isPlayMode) {
      if (playResigned) {
        resBadge = isUserInPlay
          ? { cls: "loss", text: "🏳️ Menyerah" }
          : { cls: "win", text: "🏆 Menang" };
      } else if (activePlayNode.is_game_over) {
        if (activePlayNode.result === "1-0") {
          resBadge = isWhite ? { cls: "win", text: "🏆 Menang" } : { cls: "loss", text: "Kalah" };
        } else if (activePlayNode.result === "0-1") {
          resBadge = !isWhite ? { cls: "win", text: "🏆 Menang" } : { cls: "loss", text: "Kalah" };
        } else if (activePlayNode.result === "1/2-1/2") {
          resBadge = { cls: "draw", text: "🤝 Seri" };
        }
      }
    } else if (!isExploreMode && data) {
      if (data.winner === "white") {
        resBadge = isWhite ? { cls: "win", text: "🏆 Menang" } : { cls: "loss", text: "Kalah" };
      } else if (data.winner === "black") {
        resBadge = !isWhite ? { cls: "win", text: "🏆 Menang" } : { cls: "loss", text: "Kalah" };
      } else if (data.winner === "draw") {
        resBadge = { cls: "draw", text: "🤝 Seri" };
      }
    }

    return (
      <div className="player-bar">
        <div className="player-info">
          <div className={`avatar ${color}`}>{isWhite ? "♔" : "♚"}</div>
          <div>
            <div>
              <span className="player-name">{name}</span>
              {elo && elo !== "?" && <span className="player-elo">({elo})</span>}
              <span style={{ marginLeft: 6, fontSize: "0.85rem" }}>🇮🇩</span>
              {acc != null && <span className="player-acc">Akurasi {acc}%</span>}
              {resBadge && (
                <span className={`player-res-badge ${resBadge.cls}`}>
                  {resBadge.text}
                </span>
              )}
            </div>
            {(capData.captured.length > 0 || capData.adv > 0) && (
              <div className="captured-row" title="Bidak lawan yang sudah dimakan">
                {capData.captured.map((p, idx) => (
                  <img
                    key={idx}
                    src={PIECE_SVG[p]}
                    alt={p}
                    className="captured-piece-icon"
                  />
                ))}
                {capData.adv > 0 && (
                  <span className="material-adv-badge">+{capData.adv}</span>
                )}
              </div>
            )}
          </div>
        </div>
        <div className={`clock-box ${color} ${isTurn ? "active-turn" : ""}`}>
          <span style={{ fontSize: "0.85rem", opacity: 0.75 }}>🕒</span>
          <span>{clock}</span>
        </div>
      </div>
    );
  };

  // Indices for rendering board squares
  const rankIndices = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const fileIndices = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

  return (
    <div>
      {/* HEADER */}
      <header className="app-header">
        <div
          className="brand"
          onClick={() => {
            setViewMode("dashboard");
            setSettingsOpen(false);
          }}
          title="Kembali ke Beranda (Dashboard)"
        >
          <img src="favicon.svg" alt="Logo" className="brand-logo" />
          <span>Chess Analysis Studio</span>
        </div>

        <nav className="nav-modes">
          <button
            className={`mode-pill ${viewMode === "dashboard" ? "active" : ""}`}
            onClick={() => {
              setViewMode("dashboard");
              setSettingsOpen(false);
            }}
          >
            🏠 Beranda
          </button>
          <button
            className={`mode-pill ${viewMode === "analyze" ? "active" : ""}`}
            onClick={() => {
              setViewMode("analyze");
              setSettingsOpen(false);
              if (!data) setActiveTab("pgn");
              else if (!["pgn", "moves", "puzzles", "summary"].includes(activeTab)) {
                setActiveTab("moves");
              }
            }}
          >
            📊 Analisis Game
          </button>
          <button
            className={`mode-pill ${viewMode === "play" ? "active" : ""}`}
            onClick={() => {
              setSettingsOpen(false);
              if (playHistory.length === 0) {
                startPlayGame(START_FEN, playUserColor, playLevelId);
              } else {
                setViewMode("play");
                setActiveTab("play");
              }
            }}
          >
            🤖 Lawan Stockfish
          </button>
          <button
            className={`mode-pill ${viewMode === "explore" ? "active" : ""}`}
            onClick={() => {
              setSettingsOpen(false);
              if (activeTab !== "openings" && exploreStack.length === 0) {
                const gameFen = currentMove ? currentMove.fen : START_FEN;
                const gameLbl = currentMove
                  ? `${currentMove.move_number}.${currentMove.color === "black" ? ".. " : " "}${currentMove.san}`
                  : "Posisi Awal";
                startExploreFromFen(gameFen, gameLbl);
              } else {
                setViewMode("explore");
                if (activeTab !== "openings") setActiveTab("explore");
              }
            }}
          >
            📖 Jelajah & Pembukaan
          </button>
        </nav>

        <div className="header-actions">
          {viewMode !== "dashboard" && (
            <button
              className="btn"
              onClick={() => setFlipped((f) => !f)}
              title="Putar Papan (Shortcut: F)"
            >
              🔄 Putar
            </button>
          )}
          <button
            className="btn"
            onClick={() => setSettingsOpen((o) => !o)}
            title="Pengaturan Suara, Panah, dan Tampilan"
          >
            ⚙️ Pengaturan
          </button>

          {settingsOpen && (
            <div className="settings-popover">
              <div className="settings-title">⚙️ Pengaturan Studio</div>
              <div className="setting-row" onClick={() => setSoundEnabled((s) => !s)}>
                <span>🔊 Efek Suara Catur</span>
                <span className={`toggle-pill ${soundEnabled ? "on" : "off"}`}>
                  {soundEnabled ? "ON" : "OFF"}
                </span>
              </div>
              <div
                className="setting-row"
                onClick={() => {
                  setTtsEnabled((v) => {
                    if (v) stopCoachTts();
                    return !v;
                  });
                }}
              >
                <span>🎙️ Suara Pelatih (TTS)</span>
                <span className={`toggle-pill ${ttsEnabled ? "on" : "off"}`}>
                  {ttsEnabled ? "ON" : "OFF"}
                </span>
              </div>
              <div className="setting-row" onClick={() => setShowBestArrow((a) => !a)}>
                <span>🟢 Panah Saran Terbaik</span>
                <span className={`toggle-pill ${showBestArrow ? "on" : "off"}`}>
                  {showBestArrow ? "ON" : "OFF"}
                </span>
              </div>
              <div className="setting-row" onClick={() => setShowReplyArrow((a) => !a)}>
                <span>🔴 Panah Balasan Lawan</span>
                <span className={`toggle-pill ${showReplyArrow ? "on" : "off"}`}>
                  {showReplyArrow ? "ON" : "OFF"}
                </span>
              </div>
              <div className="setting-row" onClick={() => setShowPlayEvalBar((b) => !b)}>
                <span>📊 Bar Evaluasi (Lawan AI)</span>
                <span className={`toggle-pill ${showPlayEvalBar ? "on" : "off"}`}>
                  {showPlayEvalBar ? "ON" : "OFF"}
                </span>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* DASHBOARD VIEW */}
      {viewMode === "dashboard" ? (
        <div className="dashboard-container">
          <div className="dashboard-hero">
            <div>
              <div className="dashboard-hero-title">
                Selamat Datang di Chess Analysis Studio
              </div>
              <div className="dashboard-hero-sub">
                Analisis permainan dari Chess.com & Lichess dengan Stockfish, latih kembali kesalahanmu, tantang AI berbagai level Elo, atau pelajari 3.865 teori pembukaan resmi.
              </div>
            </div>
            {data && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    setViewMode("analyze");
                    setActiveTab("moves");
                  }}
                >
                  ▶ Lanjutkan Analisis ({data.white} vs {data.black})
                </button>
                {puzzles.length > 0 && (
                  <button
                    className="btn"
                    onClick={() => {
                      setViewMode("analyze");
                      setActiveTab("puzzles");
                      loadPuzzleAt(0);
                    }}
                  >
                    🧩 Latih {puzzles.length} Kesalahan
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="dashboard-grid">
            <div
              className="dash-card"
              onClick={() => {
                setViewMode("analyze");
                setActiveTab(data ? "moves" : "pgn");
              }}
            >
              <div>
                <div className="dash-card-head">
                  <div className="dash-icon">📊</div>
                  <div>
                    <div className="dash-card-title">Analisis Pertandingan & Latihan</div>
                  </div>
                </div>
                <div className="dash-card-desc" style={{ marginTop: 10 }}>
                  Tarik riwayat game langsung dari username Chess.com / Lichess atau tempel PGN. Dapatkan akurasi, komentar pelatih AI, grafik evaluasi, serta mode latihan khusus dari blunder di gamemu.
                </div>
              </div>
              <div className="dash-card-footer">
                <span>{data ? `Terakhir: ${data.white} vs ${data.black}` : "Siap menganalisis game"}</span>
                <span>Buka Analisis →</span>
              </div>
            </div>

            <div
              className="dash-card"
              onClick={() => {
                if (playHistory.length === 0) {
                  startPlayGame(START_FEN, playUserColor, playLevelId);
                } else {
                  setViewMode("play");
                  setActiveTab("play");
                }
              }}
            >
              <div>
                <div className="dash-card-head">
                  <div className="dash-icon">🤖</div>
                  <div>
                    <div className="dash-card-title">Bermain Melawan Stockfish AI</div>
                  </div>
                </div>
                <div className="dash-card-desc" style={{ marginTop: 10 }}>
                  Latih tanding melawan mesin Stockfish dari level Pemula (~800 Elo) hingga Grandmaster. Pilih warna Putih/Hitam, drag & drop bidak ala Chess.com, dan review hasil tandingnya.
                </div>
              </div>
              <div className="dash-card-footer">
                <span>6 Tingkat Kesulitan (800 – 3200+ Elo)</span>
                <span>Mulai Bermain →</span>
              </div>
            </div>

            <div
              className="dash-card"
              onClick={() => {
                const gameFen = currentMove ? currentMove.fen : START_FEN;
                const gameLbl = currentMove
                  ? `${currentMove.move_number}.${currentMove.color === "black" ? ".. " : " "}${currentMove.san}`
                  : "Posisi Awal";
                startExploreFromFen(gameFen, gameLbl);
              }}
            >
              <div>
                <div className="dash-card-head">
                  <div className="dash-icon">🧠</div>
                  <div>
                    <div className="dash-card-title">Papan Eksplorasi Bebas (What-If)</div>
                  </div>
                </div>
                <div className="dash-card-desc" style={{ marginTop: 10 }}>
                  Coba gerakkan bidak secara bebas untuk menguji variasi alternatif dan lihat langsung 3 jalur terbaik Stockfish (Multi-PV) secara real-time.
                </div>
              </div>
              <div className="dash-card-footer">
                <span>Top 3 Variasi Stockfish Real-time</span>
                <span>Buka Eksplorasi →</span>
              </div>
            </div>

            <div
              className="dash-card"
              onClick={() => {
                setViewMode("explore");
                setActiveTab("openings");
              }}
            >
              <div>
                <div className="dash-card-head">
                  <div className="dash-icon">📖</div>
                  <div>
                    <div className="dash-card-title">Kamus 3.865 Pembukaan (ECO)</div>
                  </div>
                </div>
                <div className="dash-card-desc" style={{ marginTop: 10 }}>
                  Jelajahi seluruh database pembukaan resmi Lichess (ECO A00–E99), lihat cabang teori dari posisi papan, serta persentase kemenangan Grandmaster.
                </div>
              </div>
              <div className="dash-card-footer">
                <span>3.865 Variasi + Statistik Master</span>
                <span>Buka Kamus →</span>
              </div>
            </div>
          </div>

          {/* SAVED ANALYSIS HISTORY */}
          {savedHistory.length > 0 && (
            <div className="history-section">
              <div className="history-header">
                <div className="history-title">
                  💾 Riwayat Analisis Tersimpan ({savedHistory.length})
                </div>
                <button
                  className="btn"
                  style={{ padding: "4px 10px", fontSize: "0.78rem" }}
                  onClick={() => setSavedHistory(persistSavedHistory([]))}
                >
                  🗑️ Bersihkan Semua
                </button>
              </div>
              <div className="history-list">
                {savedHistory.map((item) => {
                  const g = item.data;
                  return (
                    <div className="history-card" key={item.id}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: "0.88rem" }}>
                          {g.white} ({g.white_elo}) vs {g.black} ({g.black_elo})
                        </div>
                        <div style={{ fontSize: "0.76rem", color: "#a9df74", marginTop: 2 }}>
                          🏁 {g.result} · {g.result_summary}
                        </div>
                        <div style={{ fontSize: "0.74rem", color: "var(--text-muted)", marginTop: 2 }}>
                          Akurasi: ♔ {g.accuracy?.white}% · ♚ {g.accuracy?.black}% · Depth {item.depth} · {item.savedAt}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                        <button
                          className="btn btn-primary"
                          style={{ padding: "5px 10px", fontSize: "0.78rem" }}
                          onClick={() => openSavedAnalysis(item)}
                        >
                          📂 Buka
                        </button>
                        <button
                          className="btn"
                          style={{ padding: "5px 8px", fontSize: "0.78rem" }}
                          onClick={() => deleteSavedEntry(item.id)}
                          title="Hapus dari riwayat"
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
      /* WORKSPACE (ANALYZE / PLAY / EXPLORE) */
      <main className="main-layout">
        {/* LEFT COLUMN: Top Player + Board + Bottom Player */}
        <section className="board-section">
          {renderPlayerBar(topColor)}

          <div className="board-wrapper">
            {/* EVALUATION BAR (Hidden in Play mode if user disables it in settings) */}
            {(viewMode !== "play" || showPlayEvalBar) && (
            <div className="eval-bar" title={`Evaluasi: ${evalText(currentEvalCp)}`}>
              {flipped ? (
                <>
                  <div className="eval-fill-white" style={{ height: `${whitePct}%` }} />
                  <div className="eval-fill-black" style={{ height: `${100 - whitePct}%` }} />
                </>
              ) : (
                <>
                  <div className="eval-fill-black" style={{ height: `${100 - whitePct}%` }} />
                  <div className="eval-fill-white" style={{ height: `${whitePct}%` }} />
                </>
              )}
              <span
                className={`eval-score-text ${currentEvalCp >= 0 ? (flipped ? "top" : "bottom") : (flipped ? "bottom" : "top")}`}
                style={{ color: currentEvalCp >= 0 ? "#111" : "#eee" }}
              >
                {evalText(currentEvalCp)}
              </span>
            </div>
            )}

            {/* CHESSBOARD */}
            <div
              ref={boardRef}
              className={`chessboard ${isInteractiveBoard ? "interactive-board" : ""}`}
            >
              {rankIndices.map((rIdx, visualRow) =>
                fileIndices.map((fIdx, visualCol) => {
                  const sqName = `${FILES[fIdx]}${8 - rIdx}`;
                  const isLight = (rIdx + fIdx) % 2 === 0;
                  const piece = boardMatrix[rIdx][fIdx];
                  const isHl = activePlayNode
                    ? activePlayNode.from_sq === sqName || activePlayNode.to_sq === sqName
                    : activeExploreNode
                    ? activeExploreNode.from_sq === sqName || activeExploreNode.to_sq === sqName
                    : activePuzzle
                    ? puzzleState === "solved" &&
                      (activePuzzle.best_from_sq === sqName || activePuzzle.best_to_sq === sqName)
                    : currentMove &&
                      (currentMove.from_sq === sqName || currentMove.to_sq === sqName);
                  const isToSq = activePlayNode
                    ? activePlayNode.to_sq === sqName
                    : activeExploreNode
                    ? activeExploreNode.to_sq === sqName
                    : activePuzzle
                    ? puzzleState === "solved" && activePuzzle.best_to_sq === sqName
                    : currentMove && currentMove.to_sq === sqName;
                  const badgeInfo = activePlayNode || activeExploreNode
                    ? null
                    : activePuzzle
                    ? isToSq
                      ? getLabelInfo("best")
                      : null
                    : isToSq
                    ? getLabelInfo(currentMove.label)
                    : null;
                  const isPuzSelected = activePuzzle && puzzleSelectedSq === sqName;
                  const isExploreSelected = activeExploreNode && exploreSelectedSq === sqName;
                  const isPlaySelected = activePlayNode && playSelectedSq === sqName;
                  const isLegalTarget =
                    (activeExploreNode && activeExploreLegalTargets.has(sqName)) ||
                    (activePlayNode && activePlayLegalTargets.has(sqName));
                  const isDragHover =
                    dragState?.isDragging &&
                    dragState.hoverSq === sqName &&
                    dragState.fromSq !== sqName;
                  const isDraggedOrigin =
                    dragState?.isDragging && dragState.fromSq === sqName;
                  const shouldGlide =
                    isToSq &&
                    !isDraggedOrigin &&
                    !(activePlayNode && activePlayNode.skipGlide) &&
                    !(activeExploreNode && activeExploreNode.skipGlide);
                  const isPuzHint =
                    activePuzzle &&
                    puzzleHintLevel >= 1 &&
                    puzzleState !== "solved" &&
                    activePuzzle.best_from_sq === sqName;
                  const isPuzWrong = activePuzzle && puzzleWrongSq === sqName;

                  return (
                    <div
                      key={sqName}
                      onPointerDown={(e) => handleBoardPointerDown(e, sqName, piece)}
                      onClick={() => {
                        if (suppressClickRef.current) return;
                        if (activePlayNode) handlePlaySquareClick(sqName, piece);
                        else if (activeExploreNode) handleExploreSquareClick(sqName, piece);
                        else if (activePuzzle) handlePuzzleSquareClick(sqName, piece);
                      }}
                      className={`sq ${isLight ? "light" : "dark"} ${isHl ? "hl" : ""} ${
                        isInteractiveBoard ? "interactive-sq" : ""
                      } ${isPuzSelected || isExploreSelected || isPlaySelected ? "sq-selected" : ""} ${
                        isDragHover ? "drag-hover" : ""
                      } ${isPuzHint ? "puzzle-hint" : ""} ${
                        isPuzWrong ? "puzzle-wrong" : ""
                      }`}
                    >
                      {visualCol === 0 && (
                        <span className="coord-rank">{8 - rIdx}</span>
                      )}
                      {visualRow === 7 && (
                        <span className="coord-file">{FILES[fIdx]}</span>
                      )}
                      {isLegalTarget && !piece && <span className="legal-dot" />}
                      {isLegalTarget && piece && <span className="legal-capture-ring" />}
                      {piece && (
                        <img
                          key={
                            shouldGlide
                              ? `glide-${activePlayNode ? `play-${playHistory.length}` : activeExploreNode ? `exp-${exploreIdx}` : activePuzzle ? puzzleState : curPly}-${sqName}`
                              : `static-${sqName}`
                          }
                          draggable={false}
                          className={`piece-img ${shouldGlide ? "piece-glide" : ""} ${
                            isDraggedOrigin ? "is-dragged-origin" : ""
                          }`}
                          style={
                            shouldGlide
                              ? (() => {
                                  const fromSq = activePlayNode
                                    ? activePlayNode.from_sq
                                    : activeExploreNode
                                    ? activeExploreNode.from_sq
                                    : activePuzzle
                                    ? activePuzzle.best_from_sq
                                    : currentMove?.from_sq;
                                  const off = getSlideOffsetPercent(fromSq, sqName, flipped);
                                  return off
                                    ? { "--slide-x": off.dx, "--slide-y": off.dy }
                                    : undefined;
                                })()
                              : undefined
                          }
                          src={PIECE_SVG[piece]}
                          alt={piece}
                        />
                      )}
                      {badgeInfo && (
                        <span className={`sq-badge bg-${badgeInfo.cls}`}>
                          {badgeInfo.symbol}
                        </span>
                      )}
                    </div>
                  );
                })
              )}

              {/* SVG ARROW OVERLAY (Play Hint / Explore Top-2 PV / Puzzle / Analysis Best & Reply) */}
              {activePlayNode ? (
                playHintArrow?.first_from_sq && (
                  <svg className="board-svg-overlay" viewBox="0 0 100 100">
                    <defs>
                      <marker
                        id="arrow-green-play"
                        markerWidth="3.2"
                        markerHeight="3.2"
                        refX="1.8"
                        refY="1.6"
                        orient="auto"
                      >
                        <polygon points="0 0, 3.2 1.6, 0 3.2" fill="#62b52f" />
                      </marker>
                    </defs>
                    <RenderArrow
                      fromSq={playHintArrow.first_from_sq}
                      toSq={playHintArrow.first_to_sq}
                      piece={playHintArrow.first_piece}
                      flipped={flipped}
                      color="#62b52f"
                      markerId="arrow-green-play"
                    />
                  </svg>
                )
              ) : activeExploreNode ? (
                showBestArrow && activeExploreNode.lines && activeExploreNode.lines.length > 0 && (
                  <svg className="board-svg-overlay" viewBox="0 0 100 100">
                    <defs>
                      <marker
                        id="arrow-green-exp"
                        markerWidth="3.2"
                        markerHeight="3.2"
                        refX="1.8"
                        refY="1.6"
                        orient="auto"
                      >
                        <polygon points="0 0, 3.2 1.6, 0 3.2" fill="#62b52f" />
                      </marker>
                      <marker
                        id="arrow-blue-exp"
                        markerWidth="3.2"
                        markerHeight="3.2"
                        refX="1.8"
                        refY="1.6"
                        orient="auto"
                      >
                        <polygon points="0 0, 3.2 1.6, 0 3.2" fill="#3b97d3" />
                      </marker>
                    </defs>
                    {activeExploreNode.lines[1]?.first_from_sq && (
                      <RenderArrow
                        fromSq={activeExploreNode.lines[1].first_from_sq}
                        toSq={activeExploreNode.lines[1].first_to_sq}
                        piece={activeExploreNode.lines[1].first_piece}
                        flipped={flipped}
                        color="#3b97d3"
                        markerId="arrow-blue-exp"
                        opacity={0.55}
                      />
                    )}
                    {activeExploreNode.lines[0]?.first_from_sq && (
                      <RenderArrow
                        fromSq={activeExploreNode.lines[0].first_from_sq}
                        toSq={activeExploreNode.lines[0].first_to_sq}
                        piece={activeExploreNode.lines[0].first_piece}
                        flipped={flipped}
                        color="#62b52f"
                        markerId="arrow-green-exp"
                        opacity={0.92}
                      />
                    )}
                  </svg>
                )
              ) : activePuzzle ? (
                (puzzleState === "solved" || puzzleHintLevel >= 2) && (
                  <svg className="board-svg-overlay" viewBox="0 0 100 100">
                    <defs>
                      <marker
                        id="arrow-green-puz"
                        markerWidth="3.2"
                        markerHeight="3.2"
                        refX="1.8"
                        refY="1.6"
                        orient="auto"
                      >
                        <polygon points="0 0, 3.2 1.6, 0 3.2" fill="#62b52f" />
                      </marker>
                    </defs>
                    <RenderArrow
                      fromSq={activePuzzle.best_from_sq}
                      toSq={activePuzzle.best_to_sq}
                      piece={activePuzzle.best_piece}
                      flipped={flipped}
                      color="#62b52f"
                      markerId="arrow-green-puz"
                    />
                  </svg>
                )
              ) : (showBestArrow || showReplyArrow) && data && (
                <svg className="board-svg-overlay" viewBox="0 0 100 100">
                  <defs>
                    <marker
                      id="arrow-green"
                      markerWidth="3.2"
                      markerHeight="3.2"
                      refX="1.8"
                      refY="1.6"
                      orient="auto"
                    >
                      <polygon points="0 0, 3.2 1.6, 0 3.2" fill="#62b52f" />
                    </marker>
                    <marker
                      id="arrow-red"
                      markerWidth="3.2"
                      markerHeight="3.2"
                      refX="1.8"
                      refY="1.6"
                      orient="auto"
                    >
                      <polygon points="0 0, 3.2 1.6, 0 3.2" fill="#e53935" />
                    </marker>
                  </defs>

                  {/* Posisi Awal (curPly === 0): Tampilkan saran pembukaan terbaik */}
                  {showBestArrow && curPly === 0 && data.initial_best?.from_sq && (
                    <RenderArrow
                      fromSq={data.initial_best.from_sq}
                      toSq={data.initial_best.to_sq}
                      piece={data.initial_best.piece}
                      flipped={flipped}
                      color="#62b52f"
                      markerId="arrow-green"
                    />
                  )}

                  {/* Saat melihat langkah ke-N:
                      1) Panah Hijau = Saran langkah terbaik pada giliran langkah tersebut (best_from_sq -> best_to_sq)
                      2) Panah Merah = Saran langkah balasan terbaik berikutnya untuk posisi di papan saat ini (next_best_from_sq -> next_best_to_sq) */}
                  {showBestArrow && currentMove && currentMove.best_from_sq && (
                    <RenderArrow
                      fromSq={currentMove.best_from_sq}
                      toSq={currentMove.best_to_sq}
                      piece={currentMove.best_piece}
                      flipped={flipped}
                      color="#62b52f"
                      markerId="arrow-green"
                      opacity={0.92}
                    />
                  )}
                  {showReplyArrow &&
                    currentMove &&
                    currentMove.next_best_from_sq &&
                    (!showBestArrow ||
                      currentMove.next_best_from_sq !== currentMove.best_from_sq ||
                      currentMove.next_best_to_sq !== currentMove.best_to_sq) && (
                      <RenderArrow
                        fromSq={currentMove.next_best_from_sq}
                        toSq={currentMove.next_best_to_sq}
                        piece={currentMove.next_best_piece}
                        flipped={flipped}
                        color="#e53935"
                        markerId="arrow-red"
                        opacity={0.82}
                        dashed={true}
                      />
                    )}
                </svg>
              )}

              {/* MODAL PILIH PERWIRA PROMOSI PION (Menteri / Benteng / Gajah / Kuda) */}
              {pendingPromotion && (
                <div
                  className="promotion-backdrop"
                  onClick={() => setPendingPromotion(null)}
                >
                  <div
                    className="promotion-dialog"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="promotion-title">
                      👑 Pilih Perwira Promosi
                    </div>
                    <div className="promotion-choices">
                      {[
                        { code: "q", label: "Menteri" },
                        { code: "r", label: "Benteng" },
                        { code: "b", label: "Gajah" },
                        { code: "n", label: "Kuda" },
                      ].map((opt) => {
                        const mv = pendingPromotion.candidates.find(
                          (c) => c.promotion === opt.code
                        );
                        if (!mv) return null;
                        const pieceKey =
                          pendingPromotion.color === "white"
                            ? opt.code.toUpperCase()
                            : opt.code;
                        return (
                          <button
                            key={opt.code}
                            className="promotion-btn"
                            onClick={() => {
                              const p = pendingPromotion;
                              setPendingPromotion(null);
                              if (p.mode === "play") {
                                playUserMoveVsAi(mv.uci, p.viaDrag);
                              } else {
                                playExploreMove(mv.uci, p.viaDrag);
                              }
                            }}
                          >
                            <img src={PIECE_SVG[pieceKey]} alt={opt.label} />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <button
                      className="btn"
                      style={{ width: "100%", padding: "5px 10px", fontSize: "0.78rem" }}
                      onClick={() => setPendingPromotion(null)}
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {renderPlayerBar(bottomColor)}
        </section>

        {/* RIGHT COLUMN: Analysis Panel */}
        <aside className="side-panel">
          {/* TABS (Disesuaikan dengan Mode Aktif agar tidak berdempetan) */}
          {viewMode === "analyze" && (
            <div className="tabs-header">
              <button
                className={`tab-btn ${activeTab === "pgn" ? "active" : ""}`}
                onClick={() => setActiveTab("pgn")}
              >
                📥 Input / Tarik Game
              </button>
              {data && (
                <>
                  <button
                    className={`tab-btn ${activeTab === "moves" ? "active" : ""}`}
                    onClick={() => setActiveTab("moves")}
                  >
                    📋 Langkah ({data.moves.length})
                  </button>
                  <button
                    className={`tab-btn ${activeTab === "puzzles" ? "active" : ""}`}
                    onClick={() => {
                      setActiveTab("puzzles");
                      loadPuzzleAt(0);
                    }}
                  >
                    🧩 Latihan ({puzzles.length})
                  </button>
                  <button
                    className={`tab-btn ${activeTab === "summary" ? "active" : ""}`}
                    onClick={() => setActiveTab("summary")}
                  >
                    📊 Ringkasan
                  </button>
                </>
              )}
            </div>
          )}

          {viewMode === "explore" && (
            <div className="tabs-header">
              <button
                className={`tab-btn ${activeTab === "explore" ? "active" : ""}`}
                onClick={() => {
                  if (exploreStack.length === 0) {
                    const gameFen = currentMove ? currentMove.fen : START_FEN;
                    const gameLbl = currentMove
                      ? `${currentMove.move_number}.${currentMove.color === "black" ? ".. " : " "}${currentMove.san}`
                      : "Posisi Awal";
                    startExploreFromFen(gameFen, gameLbl);
                  } else {
                    setActiveTab("explore");
                  }
                }}
              >
                🧠 Eksplorasi Bebas (Multi-PV)
              </button>
              <button
                className={`tab-btn ${activeTab === "openings" ? "active" : ""}`}
                onClick={() => setActiveTab("openings")}
              >
                📖 Kamus 3.865 Pembukaan
              </button>
            </div>
          )}

          {viewMode === "play" && (
            <div className="tabs-header">
              <button className="tab-btn active">
                🤖 Pertandingan Melawan Stockfish AI
              </button>
            </div>
          )}

          {/* CURRENT MOVE BANNER */}
          <div className="move-banner">
            {loading ? (
              <div style={{ width: "100%" }}>
                {(() => {
                  const realPly = analysisProgress?.ply || 0;
                  const realTotal = analysisProgress?.total || estimatedPlies;
                  const realPct =
                    realTotal > 0 ? Math.min(100, Math.round((realPly / realTotal) * 100)) : 0;
                  return (
                    <>
                      <div style={{ display: "flex", justifyContent: "space-between", color: "#a9df74", fontWeight: 600, fontSize: "0.86rem", gap: 8, flexWrap: "wrap" }}>
                        <span>
                          ⚡ {realPly > 0
                            ? `Langkah ${realPly}/${realTotal} (${analysisProgress.move_number}.${analysisProgress.color === "black" ? ".." : ""} ${formatSanWithFigurine(analysisProgress.san)}) · ${realPct}%`
                            : `Menyiapkan Stockfish Depth ${depth}...`}
                        </span>
                        <span>
                          ⏱️ {elapsedSec} dtk / Est. {formatDuration(estTotalSec)}
                        </span>
                      </div>
                      <div style={{ width: "100%", height: 7, background: "#1b1a18", borderRadius: 4, marginTop: 6, overflow: "hidden" }}>
                        <div
                          style={{
                            height: "100%",
                            width: `${realPly > 0 ? realPct : 4}%`,
                            background: "var(--accent-green)",
                            transition: "width 0.18s ease",
                          }}
                        />
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : error ? (
              <div style={{ color: "#ef4444", fontWeight: 600 }}>
                ❌ Error: {error}
              </div>
            ) : activePlayNode ? (
              <div className="move-banner-top">
                <div className="move-banner-left">
                  <span style={{ fontSize: "1.02rem", fontWeight: 800 }}>
                    {playResigned
                      ? "🏳️ Kamu Menyerah"
                      : activePlayNode.is_game_over
                      ? `🏁 Selesai (${activePlayNode.result})`
                      : playLoading
                      ? "🤖 Stockfish sedang berpikir..."
                      : activePlayNode.turn === playUserColor
                      ? `Giliran Kamu (${playUserColor === "white" ? "♔ Putih" : "♚ Hitam"})`
                      : "Giliran Stockfish AI"}
                  </span>
                  <span className="label-pill bg-good">
                    🤖 {activeLevelObj.label}
                  </span>
                </div>
                <div style={{ fontSize: "0.82rem", color: "var(--text-muted)", textAlign: "right" }}>
                  <div>Eval: <b style={{ color: "#fff" }}>{evalText(activePlayNode.eval_cp)}</b></div>
                  <div>Seret (drag) atau klik bidakmu di papan</div>
                </div>
              </div>
            ) : activeExploreNode ? (
              <div className="move-banner-top">
                <div className="move-banner-left">
                  <span style={{ fontSize: "1.02rem", fontWeight: 800 }}>
                    {exploreIdx === 0
                      ? `🚩 ${activeExploreNode.san}`
                      : `Langkah Eksplorasi: ${formatSanWithFigurine(activeExploreNode.san)}`}
                  </span>
                  <span className="label-pill bg-great">
                    🧠 Mode Bebas
                  </span>
                </div>
                <div style={{ fontSize: "0.82rem", color: "var(--text-muted)", textAlign: "right" }}>
                  <div>
                    Eval: <b style={{ color: "#fff" }}>
                      {activeExploreNode.mate_in ? `M${activeExploreNode.mate_in}` : evalText(activeExploreNode.eval_cp)}
                    </b>
                    {activeExploreNode.lines?.[0]?.first_san && (
                      <>
                        {" "}· 🟢 Terbaik:{" "}
                        <b style={{ color: "#a9df74" }}>
                          {formatSanWithFigurine(activeExploreNode.lines[0].first_san)}
                        </b>
                      </>
                    )}
                  </div>
                  <div>Klik bidak di papan atau pilih variasi di bawah</div>
                </div>
              </div>
            ) : currentMove ? (
              <>
                <div className="move-banner-top">
                  <div className="move-banner-left">
                    <span style={{ fontSize: "1.1rem", fontWeight: 800 }}>
                      {currentMove.move_number}.
                      {currentMove.color === "black" ? ".. " : " "}
                      {formatSanWithFigurine(currentMove.san)}
                    </span>
                    <span className={`label-pill bg-${getLabelInfo(currentMove.label).cls}`}>
                      {getLabelInfo(currentMove.label).symbol}{" "}
                      {getLabelInfo(currentMove.label).text}
                    </span>
                    {currentMove.phase && (
                      <span className="phase-label-tag">
                        {currentMove.phase === "opening"
                          ? "📖 Opening"
                          : currentMove.phase === "middlegame"
                          ? "⚔️ Middlegame"
                          : "👑 Endgame"}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "var(--text-muted)", textAlign: "right" }}>
                    <div>
                      Eval: <b style={{ color: "#fff" }}>{evalText(currentMove.eval_cp)}</b> ·{" "}
                      <span title="Panah Hijau di papan">
                        🟢 Saran Terbaik:{" "}
                        <b style={{ color: "#a9df74" }}>{formatSanWithFigurine(currentMove.best_move)}</b>
                      </span>
                    </div>
                    <div>
                      {currentMove.next_best_move && (
                        <span title="Panah Merah putus-putus di papan" style={{ marginRight: 8 }}>
                          🔴 Balasan: <b style={{ color: "#ff7979" }}>{formatSanWithFigurine(currentMove.next_best_move)}</b>
                        </span>
                      )}
                      <span>Rugi: {currentMove.loss}%</span>
                      <button
                        className="btn"
                        style={{ padding: "1px 7px", fontSize: "0.72rem", marginLeft: 8 }}
                        onClick={() =>
                          startExploreFromFen(
                            currentMove.fen,
                            `${currentMove.move_number}.${currentMove.color === "black" ? ".. " : " "}${currentMove.san}`
                          )
                        }
                        title="Coba langkah alternatif sendiri dari posisi ini"
                      >
                        🧠 Coba Variasi
                      </button>
                    </div>
                  </div>
                </div>
                {currentMove.comment && (
                  <div className="coach-bubble">
                    <span className="coach-avatar" title="Pelatih Catur AI">🧑‍🏫</span>
                    <span className="coach-text">{currentMove.comment}</span>
                    <button
                      className={`tts-speak-btn ${ttsPlaying ? "playing" : ""}`}
                      onClick={() => {
                        if (ttsPlaying || ttsLoading) {
                          stopCoachTts();
                        } else {
                          speakCoachText(buildCoachSpeechText(currentMove));
                        }
                      }}
                      title={ttsPlaying ? "Hentikan suara pelatih" : "Bacakan komentar pelatih (Suara Indonesia)"}
                    >
                      {ttsLoading ? "⏳ Memuat..." : ttsPlaying ? "⏹️ Stop" : "🔊 Baca"}
                    </button>
                  </div>
                )}
                {curPly === data?.moves?.length && data?.result_summary && (
                  <div className="coach-bubble" style={{ borderLeftColor: "#f5f682", marginTop: 4 }}>
                    <span className="coach-avatar">🏁</span>
                    <span>
                      <b>Hasil Akhir ({data.result}):</b> {data.result_summary}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
                Posisi Awal — Gunakan tombol panah kanan (→) atau klik langkah di bawah.
              </div>
            )}
          </div>

          {/* OPENING NAME BAR */}
          {((viewMode === "explore" && activeTab === "openings" && previewTitle) ||
            (viewMode === "analyze" && data && (currentMove?.opening || data.opening_name)) ||
            (viewMode !== "analyze" && localExplorer?.opening)) && (
            <div className="opening-bar" style={{ justifyContent: "space-between" }}>
              <div>
                <span>📖 Pembukaan: </span>
                <span style={{ color: "#fff" }}>
                  {(viewMode === "explore" && activeTab === "openings" && previewTitle) ||
                    (viewMode === "analyze"
                      ? currentMove?.opening || data?.opening_name
                      : localExplorer?.opening
                      ? `${localExplorer.opening.eco} — ${localExplorer.opening.name}`
                      : "")}
                </span>
              </div>
              {viewMode === "explore" && activeTab === "openings" && previewFen && (
                <button
                  className="btn"
                  style={{ padding: "2px 8px", fontSize: "0.72rem" }}
                  onClick={() => {
                    setPreviewFen(null);
                    setPreviewTitle("");
                  }}
                >
                  ✖ Tutup Pratinjau
                </button>
              )}
            </div>
          )}

          {/* TAB 1: MOVES NOTATION */}
          {activeTab === "moves" && (
            <div className="moves-scroll">
              {moveRows.map((row) => {
                const wActive = curPly === row.white.ply;
                const bActive = row.black && curPly === row.black.ply;
                const wInfo = getLabelInfo(row.white.label);
                const bInfo = row.black ? getLabelInfo(row.black.label) : null;

                return (
                  <div className="moves-row" key={row.moveNumber}>
                    <div className="move-num">{row.moveNumber}.</div>
                    <div
                      ref={wActive ? activeMoveRef : null}
                      className={`move-cell ${wActive ? "active" : ""}`}
                      onClick={() => {
                        setAutoPlay(false);
                        setCurPly(row.white.ply);
                      }}
                    >
                      <span className="move-san">
                        {formatSanWithFigurine(row.white.san)}
                      </span>
                      <span className={`move-tag text-${wInfo.cls}`}>
                        {wInfo.symbol} {wInfo.text}
                      </span>
                    </div>

                    {row.black ? (
                      <div
                        ref={bActive ? activeMoveRef : null}
                        className={`move-cell ${bActive ? "active" : ""}`}
                        onClick={() => {
                          setAutoPlay(false);
                          setCurPly(row.black.ply);
                        }}
                      >
                        <span className="move-san">
                          {formatSanWithFigurine(row.black.san)}
                        </span>
                        <span className={`move-tag text-${bInfo.cls}`}>
                          {bInfo.symbol} {bInfo.text}
                        </span>
                      </div>
                    ) : (
                      <div />
                    )}
                  </div>
                );
              })}
              {data && (
                <div
                  className={`game-result-footer ${
                    data.winner === "white"
                      ? "win-white"
                      : data.winner === "black"
                      ? "win-black"
                      : data.winner === "draw"
                      ? "draw"
                      : ""
                  }`}
                >
                  <div>
                    🏁 {data.result} — {data.result_summary || data.termination || "Selesai"}
                  </div>
                  <div className="export-bar" style={{ justifyContent: "center" }}>
                    <button
                      className="btn"
                      style={{ padding: "4px 10px", fontSize: "0.75rem" }}
                      onClick={copyAnnotatedPgn}
                    >
                      {copiedPgnMsg ? "✅ PGN Tersalin!" : "📋 Salin PGN Berkomentar"}
                    </button>
                    <button
                      className="btn"
                      style={{ padding: "4px 10px", fontSize: "0.75rem" }}
                      onClick={downloadAnnotatedPgn}
                    >
                      ⬇️ Unduh .PGN
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 1.05: PLAY VS STOCKFISH AI */}
          {activeTab === "play" && (
            <div className="tab-content-pad">
              <div className="play-setup-card">
                <div className="explorer-section-title" style={{ marginBottom: 8 }}>
                  🤖 Pengaturan Lawan Stockfish
                </div>
                <div className="import-row" style={{ marginBottom: 8 }}>
                  <select
                    className="depth-select"
                    style={{ flex: 1 }}
                    value={playLevelId}
                    onChange={(e) => setPlayLevelId(e.target.value)}
                  >
                    {AI_LEVELS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                  <select
                    className="import-select"
                    value={playUserColor}
                    onChange={(e) => setPlayUserColor(e.target.value)}
                  >
                    <option value="white">♔ Main Putih</option>
                    <option value="black">♚ Main Hitam</option>
                  </select>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button
                    className="btn btn-primary"
                    style={{ flex: 1, fontSize: "0.82rem" }}
                    disabled={playLoading}
                    onClick={() => startPlayGame(START_FEN, playUserColor, playLevelId)}
                  >
                    ♻️ Mulai Game Baru
                  </button>
                  {currentMove && (
                    <button
                      className="btn"
                      style={{ flex: 1, fontSize: "0.82rem" }}
                      disabled={playLoading}
                      onClick={() => startPlayGame(currentMove.fen, playUserColor, playLevelId)}
                      title="Lanjutkan bermain melawan Stockfish dari posisi langkah yang sedang dilihat"
                    >
                      📍 Lanjut dari Posisi Game
                    </button>
                  )}
                </div>
              </div>

              {playError && (
                <div style={{ color: "#fca5a5", fontSize: "0.82rem", marginBottom: 8 }}>
                  ❌ {playError}
                </div>
              )}

              {(playResigned || activePlayNode?.is_game_over) && (
                <div className="play-result-banner">
                  {playResigned
                    ? `🏳️ Kamu Kalah (Menyerah). Hasil: ${playUserColor === "white" ? "0-1" : "1-0"} — Stockfish AI Menang`
                    : (() => {
                        const res = activePlayNode.result;
                        const userWon =
                          (res === "1-0" && playUserColor === "white") ||
                          (res === "0-1" && playUserColor === "black");
                        const isDraw = res === "1/2-1/2";
                        if (isDraw) {
                          return `🤝 Pertandingan Berakhir Seri (${res}) — ${activePlayNode.termination_reason}`;
                        }
                        if (userWon) {
                          return `🏆 Selamat, Kamu Menang! (${res}) — ${activePlayNode.termination_reason}`;
                        }
                        return `😞 Kamu Kalah (${res}) — ${activePlayNode.termination_reason}`;
                      })()}
                </div>
              )}

              {/* Log Notasi Pertandingan vs AI */}
              <div className="explorer-section-title">
                📜 Catatan Langkah Pertandingan ({Math.max(0, playHistory.length - 1)} ply)
              </div>
              <div className="play-moves-log">
                {playHistory.length <= 1 ? (
                  <span style={{ color: "var(--text-muted)" }}>
                    Belum ada langkah — gerakkan bidakmu di papan dengan drag & drop atau klik!
                  </span>
                ) : (
                  (() => {
                    const movesOnly = playHistory.slice(1).filter((m) => m.san);
                    const pairs = [];
                    for (let i = 0; i < movesOnly.length; i += 2) {
                      pairs.push(
                        `${i / 2 + 1}. ${formatSanWithFigurine(movesOnly[i].san)}${
                          movesOnly[i + 1] ? " " + formatSanWithFigurine(movesOnly[i + 1].san) : ""
                        }`
                      );
                    }
                    return pairs.join("   ");
                  })()
                )}
              </div>

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button
                  className="btn"
                  style={{ fontSize: "0.8rem" }}
                  disabled={playLoading || playHistory.length < 3 || playResigned || activePlayNode?.is_game_over}
                  onClick={() => {
                    setPlaySelectedSq(null);
                    setPlayHintArrow(null);
                    // Mundur 1 giliran penuh (AI + Player)
                    setPlayHistory((prev) => prev.slice(0, Math.max(1, prev.length - 2)));
                  }}
                >
                  ↩️ Undo
                </button>
                <button
                  className="btn"
                  style={{ fontSize: "0.8rem" }}
                  disabled={playLoading || !activePlayNode || activePlayNode.is_game_over || playResigned}
                  onClick={requestPlayHint}
                >
                  💡 Saran Langkah
                </button>
                <button
                  className="btn"
                  style={{ fontSize: "0.8rem" }}
                  disabled={playLoading || !activePlayNode || activePlayNode.is_game_over || playResigned}
                  onClick={() => {
                    setPlayResigned(true);
                    if (soundEnabled) playChessSound("gameover");
                  }}
                >
                  🏳️ Menyerah
                </button>
                {playHistory.length > 1 && (
                  <button
                    className="btn btn-primary"
                    style={{ marginLeft: "auto", fontSize: "0.8rem" }}
                    disabled={loading}
                    onClick={() => {
                      const movesOnly = playHistory.slice(1).filter((m) => m.san);
                      const tokens = [];
                      for (let i = 0; i < movesOnly.length; i += 2) {
                        tokens.push(`${i / 2 + 1}. ${movesOnly[i].san}${movesOnly[i + 1] ? " " + movesOnly[i + 1].san : ""}`);
                      }
                      const resTag = playResigned
                        ? playUserColor === "white"
                          ? "0-1"
                          : "1-0"
                        : activePlayNode?.result || "*";
                      const wPlayer = playUserColor === "white" ? "Kamu" : `Stockfish (${activeLevelObj.label})`;
                      const bPlayer = playUserColor === "black" ? "Kamu" : `Stockfish (${activeLevelObj.label})`;
                      const customPgn = `[Event "Latih Tanding vs Stockfish"]\n[White "${wPlayer}"]\n[Black "${bPlayer}"]\n[Result "${resTag}"]\n\n${tokens.join(" ")} ${resTag}`;
                      setPgn(customPgn);
                      runAnalysis(customPgn, 12);
                    }}
                    title="Analisis permainan yang baru dimainkan melawan Stockfish"
                  >
                    🚀 Analisis Game Ini
                  </button>
                )}
              </div>
            </div>
          )}

          {/* TAB 1.1: FREE EXPLORATION / WHAT-IF + TOP 3 MULTI-PV */}
          {activeTab === "explore" && (
            <div className="tab-content-pad">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
                <div className="explorer-section-title" style={{ marginBottom: 0 }}>
                  🧠 Papan Eksplorasi Bebas ("Coba Langkah Sendiri")
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    className="btn"
                    style={{ padding: "4px 8px", fontSize: "0.74rem" }}
                    disabled={exploreLoading}
                    onClick={() => {
                      const gameFen = currentMove ? currentMove.fen : START_FEN;
                      const gameLbl = currentMove
                        ? `${currentMove.move_number}.${currentMove.color === "black" ? ".. " : " "}${currentMove.san}`
                        : "Posisi Awal";
                      startExploreFromFen(gameFen, gameLbl);
                    }}
                    title="Muat ulang papan eksplorasi dari posisi langkah game saat ini"
                  >
                    📍 Dari Posisi Game
                  </button>
                  <button
                    className="btn"
                    style={{ padding: "4px 8px", fontSize: "0.74rem" }}
                    disabled={exploreLoading}
                    onClick={() => startExploreFromFen(START_FEN, "Posisi Awal")}
                    title="Mulai eksplorasi dari posisi awal catur"
                  >
                    ♻️ Papan Awal
                  </button>
                </div>
              </div>

              {/* Breadcrumb langkah eksplorasi */}
              {exploreStack.length > 0 && (
                <div className="explore-history-bar">
                  {exploreStack.map((node, idx) => (
                    <button
                      key={idx}
                      className={`explore-chip ${idx === exploreIdx ? "active" : ""}`}
                      onClick={() => {
                        setExploreSelectedSq(null);
                        setExploreIdx(idx);
                      }}
                    >
                      {idx === 0 ? `🚩 ${node.san}` : `${idx}. ${formatSanWithFigurine(node.san)}`}
                    </button>
                  ))}
                </div>
              )}

              {exploreError && (
                <div style={{ color: "#fca5a5", fontSize: "0.82rem", marginBottom: 8 }}>
                  ❌ {exploreError}
                </div>
              )}

              {activeExploreNode && (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.82rem", color: "var(--text-muted)", marginBottom: 6 }}>
                    <span>
                      {activeExploreNode.is_game_over ? (
                        <b style={{ color: "#f5f682" }}>🏁 Permainan Selesai ({activeExploreNode.result})</b>
                      ) : (
                        <>
                          Giliran: <b style={{ color: "#fff" }}>{activeExploreNode.turn === "white" ? "♔ Putih" : "♚ Hitam"}</b> — Klik bidak di papan untuk mencoba langkah!
                        </>
                      )}
                    </span>
                    {exploreLoading && <span style={{ color: "#a9df74" }}>⏳ Menghitung...</span>}
                  </div>

                  {activeExploreNode.opening && (
                    <div style={{ fontSize: "0.78rem", color: "#d5b48c", marginBottom: 8 }}>
                      📖 {activeExploreNode.opening}
                    </div>
                  )}

                  <div className="explorer-section-title" style={{ marginTop: 6 }}>
                    ⚡ Top 3 Variasi Terbaik Stockfish (Multi-PV)
                  </div>

                  {activeExploreNode.lines && activeExploreNode.lines.length > 0 ? (
                    <div className="pv-list">
                      {activeExploreNode.lines.map((line) => {
                        const isPos = line.eval_cp >= 0;
                        const scoreLabel = line.mate_in
                          ? `M${line.mate_in}`
                          : evalText(line.eval_cp);
                        return (
                          <div className={`pv-card rank-${line.rank}`} key={line.rank}>
                            <span className={`pv-eval-pill ${isPos ? "pos" : "neg"}`}>
                              {scoreLabel}
                            </span>
                            <div className="pv-moves-text" title={line.pv_san.join(" ")}>
                              <b style={{ color: line.rank === 1 ? "#a9df74" : "#fff" }}>
                                #{line.rank}
                              </b>{" "}
                              {line.pv_san.map((s) => formatSanWithFigurine(s)).join(" ")}
                            </div>
                            {line.first_uci && (
                              <button
                                className="btn"
                                style={{ padding: "3px 8px", fontSize: "0.73rem", flexShrink: 0 }}
                                disabled={exploreLoading}
                                onClick={() => playExploreMove(line.first_uci)}
                                title={`Mainkan ${line.first_san} di papan`}
                              >
                                ▶ {formatSanWithFigurine(line.first_san)}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                      Tidak ada variasi lanjutan (posisi akhir).
                    </div>
                  )}

                  <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
                    <button
                      className="btn"
                      style={{ flex: 1, fontSize: "0.8rem" }}
                      disabled={exploreIdx <= 0 || exploreLoading}
                      onClick={() => {
                        setExploreSelectedSq(null);
                        setExploreIdx((i) => Math.max(0, i - 1));
                      }}
                    >
                      ◀ Mundur 1 Langkah
                    </button>
                    <button
                      className="btn"
                      style={{ flex: 1, fontSize: "0.8rem" }}
                      disabled={exploreIdx >= exploreStack.length - 1 || exploreLoading}
                      onClick={() => {
                        setExploreSelectedSq(null);
                        setExploreIdx((i) => Math.min(exploreStack.length - 1, i + 1));
                      }}
                    >
                      Maju 1 Langkah ▶
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 1.2: RETRY MISTAKES / PUZZLE MODE */}
          {activeTab === "puzzles" && (
            <div className="tab-content-pad">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, flexWrap: "wrap", gap: 6 }}>
                <div className="explorer-section-title" style={{ marginBottom: 0 }}>
                  🎯 Latih & Perbaiki Kesalahan ({Object.keys(solvedPlies).length}/{puzzles.length} Selesai)
                </div>
                <div className="eco-pills" style={{ marginBottom: 0 }}>
                  {[
                    { k: "all", label: "Semua" },
                    { k: "white", label: "♔ Putih" },
                    { k: "black", label: "♚ Hitam" },
                  ].map((s) => (
                    <button
                      key={s.k}
                      className={`eco-pill ${puzzleSideFilter === s.k ? "active" : ""}`}
                      onClick={() => setPuzzleSideFilter(s.k)}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {!data ? (
                <div style={{ fontSize: "0.86rem", color: "var(--text-muted)" }}>
                  Jalankan analisis PGN terlebih dahulu untuk mengumpulkan daftar Blunder & Kesalahan dari permainanmu.
                </div>
              ) : puzzles.length === 0 ? (
                <div style={{ fontSize: "0.86rem", color: "#a9df74" }}>
                  🎉 Luar biasa! Tidak ditemukan langkah Kesalahan (?) atau Blunder (??) untuk filter ini.
                </div>
              ) : (
                activePuzzle && (
                  <>
                    <div className="puzzle-card">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                        <span style={{ fontWeight: 800, fontSize: "0.95rem" }}>
                          Teka-teki #{puzzleIdx + 1} dari {puzzles.length} — Giliran{" "}
                          {activePuzzle.color === "white" ? "♔ Putih" : "♚ Hitam"}
                        </span>
                        <span className={`label-pill bg-${getLabelInfo(activePuzzle.label).cls}`}>
                          {getLabelInfo(activePuzzle.label).symbol} Langkah asli:{" "}
                          {activePuzzle.move_number}.
                          {activePuzzle.color === "black" ? ".. " : " "}
                          {formatSanWithFigurine(activePuzzle.san)} (-{activePuzzle.loss}%)
                        </span>
                      </div>

                      <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                        Di permainan asli, langkah <b>{formatSanWithFigurine(activePuzzle.san)}</b> merupakan{" "}
                        <b>{getLabelInfo(activePuzzle.label).text}</b>. Klik bidak{" "}
                        <b>{activePuzzle.color === "white" ? "Putih" : "Hitam"}</b> di papan lalu klik petak tujuan untuk memainkan langkah terbaik!
                      </div>

                      {puzzleState === "prompt" && (
                        <div className="puzzle-status-box prompt">
                          👉 {puzzleSelectedSq
                            ? `Bidak di petak ${puzzleSelectedSq.toUpperCase()} dipilih — sekarang klik petak tujuan di papan!`
                            : `Klik bidak ${activePuzzle.color === "white" ? "Putih" : "Hitam"} di papan yang harus digerakkan.`}
                        </div>
                      )}

                      {puzzleState === "wrong" && (
                        <div className="puzzle-status-box wrong">
                          ❌ Belum tepat! Itu bukan langkah terbaik menurut Stockfish. Coba lagi atau gunakan tombol Petunjuk di bawah.
                        </div>
                      )}

                      {puzzleState === "solved" && (
                        <div className="puzzle-status-box correct">
                          ✅ <b>Benar sekali!</b> Langkah terbaik adalah{" "}
                          <b>{formatSanWithFigurine(activePuzzle.best_move)}</b> ({activePuzzle.best_from_sq} →{" "}
                          {activePuzzle.best_to_sq}).
                          {activePuzzle.comment && (
                            <div style={{ marginTop: 4, fontWeight: 400, fontSize: "0.8rem" }}>
                              🧑‍🏫 {activePuzzle.comment}
                            </div>
                          )}
                        </div>
                      )}

                      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                        <button
                          className="btn"
                          disabled={puzzleState === "solved"}
                          onClick={() => setPuzzleHintLevel((h) => Math.min(2, h + 1))}
                        >
                          💡 {puzzleHintLevel === 0 ? "Petunjuk Bidak" : "Tampilkan Panah"}
                        </button>
                        <button
                          className="btn"
                          disabled={puzzleState === "solved"}
                          onClick={() => {
                            setPuzzleHintLevel(2);
                            setPuzzleState("solved");
                            setSolvedPlies((prev) => ({ ...prev, [activePuzzle.ply]: true }));
                          }}
                        >
                          👁️ Lihat Jawaban
                        </button>
                        <button
                          className="btn"
                          onClick={() => {
                            setActiveTab("moves");
                            setCurPly(activePuzzle.ply);
                          }}
                        >
                          📋 Lihat di Notasi
                        </button>
                        {puzzleIdx + 1 < puzzles.length && (
                          <button
                            className="btn btn-primary"
                            style={{ marginLeft: "auto" }}
                            onClick={() => loadPuzzleAt(puzzleIdx + 1)}
                          >
                            Teka-teki Berikutnya ▶
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="explorer-section-title">
                      Daftar Kesalahan & Blunder di Permainan Ini
                    </div>
                    <div className="puzzle-list">
                      {puzzles.map((p, idx) => {
                        const info = getLabelInfo(p.label);
                        const isDone = solvedPlies[p.ply];
                        return (
                          <button
                            key={p.ply}
                            className={`puzzle-item-btn ${idx === puzzleIdx ? "active" : ""}`}
                            onClick={() => loadPuzzleAt(idx)}
                          >
                            <span>
                              <b>
                                #{idx + 1} · Langkah {p.move_number}
                                {p.color === "black" ? "..." : "."}
                              </b>{" "}
                              {formatSanWithFigurine(p.san)}{" "}
                              <span className={`text-${info.cls}`}>
                                ({info.symbol} {info.text} · -{p.loss}%)
                              </span>
                            </span>
                            <span>{isDone ? "✅ Selesai" : "🎯 Latih"}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )
              )}
            </div>
          )}

          {/* TAB 1.5: OPENING EXPLORER & 3.865 CATALOG */}
          {activeTab === "openings" && (
            <div className="tab-content-pad">
              {/* KELANJUTAN LANGKAH BUKU DARI POSISI PAPAN SAAT INI */}
              <div className="explorer-section-title">
                🌿 Kelanjutan Teori Buku dari Posisi Papan Saat Ini
              </div>
              {localExplorer.continuations && localExplorer.continuations.length > 0 ? (
                <div className="explorer-cont-list">
                  {localExplorer.continuations.slice(0, 6).map((c) => {
                    const mStat = masterStats?.moves?.find((m) => m.san === c.san);
                    const totalGames = mStat ? mStat.white + mStat.draws + mStat.black : 0;
                    const wPct = totalGames ? Math.round((mStat.white / totalGames) * 100) : null;
                    const dPct = totalGames ? Math.round((mStat.draws / totalGames) * 100) : null;
                    const bPct = totalGames ? Math.max(0, 100 - wPct - dPct) : null;

                    return (
                      <div className="explorer-cont-row" key={c.san}>
                        <div style={{ fontWeight: 800, color: "#a9df74" }}>
                          {formatSanWithFigurine(c.san)}
                        </div>
                        <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          <span className="eco-badge">{c.eco}</span>
                          <span title={c.name}>{c.name}</span>
                        </div>
                        {totalGames > 0 ? (
                          <div
                            className="wdl-bar"
                            title={`Master Games (${totalGames.toLocaleString()}): Putih ${wPct}% | Seri ${dPct}% | Hitam ${bPct}%`}
                          >
                            {wPct > 0 && <div className="wdl-w" style={{ width: `${wPct}%` }}>{wPct}%</div>}
                            {dPct > 0 && <div className="wdl-d" style={{ width: `${dPct}%` }}>{dPct}%</div>}
                            {bPct > 0 && <div className="wdl-b" style={{ width: `${bPct}%` }}>{bPct}%</div>}
                          </div>
                        ) : (
                          <div style={{ textAlign: "right", fontSize: "0.75rem", color: "#d5b48c" }}>
                            {c.count} variasi
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginBottom: 14 }}>
                  Posisi papan saat ini sudah berada di luar jalur pembukaan standar.
                </div>
              )}

              {/* PENCARIAN 3.865 KATALOG PEMBUKAAN */}
              <div className="explorer-section-title">
                🔎 Kamus Lengkap ({opCatalog.total_catalog.toLocaleString()} Variasi ECO A00–E99)
              </div>
              <div className="opening-search-bar">
                <input
                  type="text"
                  className="opening-search-input"
                  value={opQuery}
                  onChange={(e) => setOpQuery(e.target.value)}
                  placeholder="Cari nama / ECO / langkah (misal: Sicilian, Pirc, London, B07, 1. e4 c5)..."
                />
              </div>
              <div className="eco-pills">
                {[
                  { code: "", label: "Semua" },
                  { code: "A", label: "A (Flank/English)" },
                  { code: "B", label: "B (Sicilian/Pirc/Caro)" },
                  { code: "C", label: "C (1.e4 e5/French)" },
                  { code: "D", label: "D (1.d4 d5/Queen's)" },
                  { code: "E", label: "E (Indian/Catalan)" },
                ].map((item) => (
                  <button
                    key={item.code}
                    className={`eco-pill ${opEcoFilter === item.code ? "active" : ""}`}
                    onClick={() => setOpEcoFilter(item.code)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="catalog-list">
                {opCatalog.items.map((op, idx) => (
                  <div className="catalog-card" key={`${op.eco}-${idx}`}>
                    <div className="catalog-card-top">
                      <div style={{ fontWeight: 700, fontSize: "0.85rem" }}>
                        <span className="eco-badge">{op.eco}</span>
                        <span>{op.name}</span>
                      </div>
                      <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                        {op.fen && (
                          <button
                            className="btn"
                            style={{ padding: "3px 8px", fontSize: "0.73rem" }}
                            onClick={() => {
                              setPreviewFen(op.fen);
                              setPreviewTitle(`${op.eco} — ${op.name}`);
                            }}
                            title="Lihat posisi pembukaan ini di papan"
                          >
                            👁️ Lihat
                          </button>
                        )}
                        <button
                          className="btn btn-primary"
                          style={{ padding: "3px 8px", fontSize: "0.73rem" }}
                          onClick={() => {
                            setPreviewFen(null);
                            setPreviewTitle("");
                            const fullPgn = `[Event "${op.name}"]\n[ECO "${op.eco}"]\n\n${op.pgn}`;
                            setPgn(fullPgn);
                            runAnalysis(fullPgn, 12);
                          }}
                          title="Muat dan analisis variasi pembukaan ini"
                        >
                          🚀 Analisis
                        </button>
                      </div>
                    </div>
                    <div className="catalog-pgn">{op.pgn}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: SUMMARY & GAME METADATA */}
          {activeTab === "summary" && data && (
            <div className="tab-content-pad">
              {/* ESTIMASI RATING PERFORMA (GAME RATING) */}
              {data.game_rating && (data.game_rating.white || data.game_rating.black) && (
                <div className="game-rating-box">
                  <div>
                    <div className="game-rating-val">{data.game_rating.white ?? "-"}</div>
                    <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>♔ {data.white}</div>
                  </div>
                  <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#a9df74" }}>
                    🏆 Estimasi<br />Rating Performa
                  </div>
                  <div>
                    <div className="game-rating-val">{data.game_rating.black ?? "-"}</div>
                    <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>♚ {data.black}</div>
                  </div>
                </div>
              )}

              {/* AKURASI PER FASE PERMAINAN */}
              {data.phase_accuracy && (
                <div className="phase-card">
                  <div className="explorer-section-title" style={{ marginBottom: 6 }}>
                    📈 Akurasi per Fase Permainan
                  </div>
                  {[
                    { key: "opening", label: "📖 Pembukaan (Opening)" },
                    { key: "middlegame", label: "⚔️ Babak Tengah (Middlegame)" },
                    { key: "endgame", label: "👑 Babak Akhir (Endgame)" },
                  ].map((ph) => {
                    const wAcc = data.phase_accuracy.white?.[ph.key];
                    const bAcc = data.phase_accuracy.black?.[ph.key];
                    return (
                      <div className="phase-row" key={ph.key}>
                        <div className="phase-val" style={{ color: wAcc != null ? "#a9df74" : "var(--text-muted)" }}>
                          {wAcc != null ? `${wAcc}%` : "—"}
                        </div>
                        <div style={{ textAlign: "center", color: "#e5e3de", fontWeight: 600 }}>
                          {ph.label}
                        </div>
                        <div className="phase-val" style={{ color: bAcc != null ? "#a9df74" : "var(--text-muted)" }}>
                          {bAcc != null ? `${bAcc}%` : "—"}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="summary-grid">
                <div className="summary-cell">{data.white} ({data.white_elo})</div>
                <div className="summary-label">Pemain</div>
                <div className="summary-cell">{data.black} ({data.black_elo})</div>

                <div className="summary-cell" style={{ color: "#a9df74", fontSize: "1.1rem" }}>
                  {data.accuracy.white}%
                </div>
                <div className="summary-label">Akurasi</div>
                <div className="summary-cell" style={{ color: "#a9df74", fontSize: "1.1rem" }}>
                  {data.accuracy.black}%
                </div>

                {["brilliant", "great", "best", "good", "book", "inaccuracy_minor", "inaccuracy", "mistake", "blunder"].map(
                  (k) => (
                    <React.Fragment key={k}>
                      <div className={`summary-cell text-${k}`}>
                        {data.counts?.white?.[k] ?? 0}
                      </div>
                      <div className="summary-label">{LABEL_INFO[k].text}</div>
                      <div className={`summary-cell text-${k}`}>
                        {data.counts?.black?.[k] ?? 0}
                      </div>
                    </React.Fragment>
                  )
                )}
              </div>

              <div className="meta-card">
                <div><b>Event:</b> {data.event} ({data.site})</div>
                {data.date && <div><b>Tanggal:</b> {data.date}</div>}
                <div><b>Hasil:</b> {data.result} {data.termination ? `— ${data.termination}` : ""}</div>
                <div><b>Time Control:</b> {data.initial_clock} ({data.time_control}s)</div>
                {(data.opening_name || data.eco) && (
                  <div><b>Pembukaan (ECO):</b> {data.opening_name || data.eco}</div>
                )}
                {data.link && (
                  <div>
                    <b>Link:</b>{" "}
                    <a href={data.link} target="_blank" rel="noreferrer" style={{ color: "#81b64c" }}>
                      Buka di Chess.com
                    </a>
                  </div>
                )}
              </div>

              <div className="export-bar">
                <button
                  className="btn"
                  style={{ flex: 1, fontSize: "0.82rem" }}
                  onClick={copyAnnotatedPgn}
                >
                  {copiedPgnMsg ? "✅ PGN Berkomentar Tersalin!" : "📋 Salin PGN Berkomentar"}
                </button>
                <button
                  className="btn btn-primary"
                  style={{ flex: 1, fontSize: "0.82rem" }}
                  onClick={downloadAnnotatedPgn}
                >
                  ⬇️ Unduh File .PGN
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: INPUT PGN & TARIK GAME CHESS.COM / LICHESS */}
          {activeTab === "pgn" && (
            <div className="tab-content-pad">
              {/* SECTION TARIK GAME ONLINE */}
              <div className="import-box">
                <div className="explorer-section-title" style={{ marginBottom: 6 }}>
                  🔗 Tarik Game Langsung dari Akun Online
                </div>
                <div className="import-row">
                  <select
                    className="import-select"
                    value={importPlatform}
                    onChange={(e) => setImportPlatform(e.target.value)}
                  >
                    <option value="chesscom">♟️ Chess.com</option>
                    <option value="lichess">♞ Lichess</option>
                  </select>
                  <input
                    type="text"
                    className="opening-search-input"
                    value={importUsername}
                    onChange={(e) => setImportUsername(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && fetchOnlineGames()}
                    placeholder="Ketik username (misal: snippetss)..."
                  />
                  <button
                    className="btn btn-primary"
                    disabled={importLoading || !importUsername.trim()}
                    onClick={fetchOnlineGames}
                  >
                    {importLoading ? "⏳ Mengambil..." : "🔍 Cari Game"}
                  </button>
                </div>

                {importError && (
                  <div style={{ color: "#fca5a5", fontSize: "0.8rem", marginTop: 8 }}>
                    ❌ {importError}
                  </div>
                )}

                {importedGames && importedGames.length === 0 && (
                  <div style={{ color: "var(--text-muted)", fontSize: "0.8rem", marginTop: 8 }}>
                    Tidak ada riwayat game catur standar yang ditemukan untuk akun tersebut.
                  </div>
                )}

                {importedGames && importedGames.length > 0 && (
                  <div className="imported-games-list">
                    {importedGames.map((g) => {
                      const outcomeText =
                        g.user_outcome === "win" ? "Menang" : g.user_outcome === "draw" ? "Seri" : "Kalah";
                      return (
                        <div className="imported-game-card" key={g.id}>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                              <span className={`outcome-pill outcome-${g.user_outcome}`}>
                                {outcomeText} ({g.result})
                              </span>
                              <span style={{ fontWeight: 700 }}>
                                {g.user_color === "white" ? "♔" : "♚"}{" "}
                                {g.white} ({g.white_elo}) vs {g.black} ({g.black_elo})
                              </span>
                            </div>
                            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 3 }}>
                              ⏱️ {g.time_class ? `${g.time_class} · ` : ""}{g.time_control}
                              {g.date ? ` · ${g.date}` : ""}
                              {g.opening ? ` · 📖 ${g.opening}` : ""}
                            </div>
                          </div>
                          <div style={{ display: "flex", gap: 5, flexShrink: 0 }}>
                            <button
                              className="btn"
                              style={{ padding: "4px 8px", fontSize: "0.74rem" }}
                              onClick={() => {
                                setPgn(g.pgn);
                                setFlipped(g.user_color === "black");
                              }}
                              title="Masukkan PGN ke kotak di bawah tanpa langsung menganalisis"
                            >
                              📝 Muat
                            </button>
                            <button
                              className="btn btn-primary"
                              style={{ padding: "4px 9px", fontSize: "0.74rem" }}
                              disabled={loading}
                              onClick={() => {
                                setPgn(g.pgn);
                                setFlipped(g.user_color === "black");
                                runAnalysis(g.pgn, depth);
                              }}
                              title="Langsung analisis game ini dengan Depth yang dipilih"
                            >
                              🚀 Analisis
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="explorer-section-title" style={{ marginBottom: 6 }}>
                📝 Atau Tempel PGN Manual
              </div>
              <textarea
                className="pgn-textarea"
                style={{ height: 108 }}
                value={pgn}
                onChange={(e) => setPgn(e.target.value)}
                placeholder="Tempel PGN dari Chess.com atau Lichess di sini..."
              />
              <div className="pgn-controls">
                <label style={{ fontSize: "0.88rem", fontWeight: 600 }}>
                  Kedalaman (Depth):{" "}
                  <select
                    className="depth-select"
                    value={depth}
                    onChange={(e) => setDepth(Number(e.target.value))}
                  >
                    {[10, 12, 14, 16, 18, 20, 22, 24].map((d) => (
                      <option key={d} value={d}>
                        Depth {d} ({DEPTH_CONFIG[d].label} — Est. {formatDuration(getEstimatedSeconds(d))})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div style={{ marginTop: 10, fontSize: "0.8rem", color: "var(--text-muted)" }}>
                💡 Terdeteksi sekitar <b>{estimatedPlies} langkah (ply)</b> pada PGN ini. Perkiraan waktu selesai untuk{" "}
                <b>Depth {depth}</b> adalah <b>{formatDuration(getEstimatedSeconds(depth))}</b>.
              </div>
              <div style={{ marginTop: 16, display: "flex", justifyContent: "center" }}>
                <button
                  className="btn btn-primary"
                  style={{ minWidth: 240, padding: "10px 24px", fontSize: "0.95rem" }}
                  disabled={loading || !pgn.trim()}
                  onClick={() => runAnalysis(pgn, depth)}
                >
                  {loading
                    ? `⏳ Menganalisis (${elapsedSec}s / ${formatDuration(estTotalSec)})`
                    : "🚀 Jalankan Analisis"}
                </button>
              </div>
            </div>
          )}

          {/* EVALUATION GRAPH & PLAYBACK NAVIGATION (Hanya tampil di Mode Analisis Game saat ada data) */}
          {viewMode === "analyze" && data && (
            <>
              <div className="graph-box">
                <canvas
                  ref={canvasRef}
                  className="graph-canvas"
                  width={500}
                  height={76}
                  title="Klik grafik untuk melompat ke langkah tersebut"
                  onClick={(e) => {
                    if (!data || !data.moves.length) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = (e.clientX - rect.left) / rect.width;
                    const targetPly = Math.max(
                      1,
                      Math.min(data.moves.length, Math.round(ratio * data.moves.length))
                    );
                    setAutoPlay(false);
                    setCurPly(targetPly);
                  }}
                />
              </div>

              <div className="nav-controls">
                <button
                  className="nav-btn"
                  title="Posisi Awal (ArrowUp)"
                  onClick={() => {
                    setAutoPlay(false);
                    setCurPly(0);
                  }}
                >
                  ⏮
                </button>
                <button
                  className="nav-btn"
                  title="Langkah Sebelumnya (ArrowLeft)"
                  onClick={() => {
                    setAutoPlay(false);
                    setCurPly((p) => Math.max(0, p - 1));
                  }}
                >
                  ◀
                </button>
                <button
                  className="nav-btn"
                  title="Putar Otomatis"
                  onClick={() => setAutoPlay((a) => !a)}
                >
                  {autoPlay ? "⏸" : "▶"}
                </button>
                <button
                  className="nav-btn"
                  title="Langkah Berikutnya (ArrowRight)"
                  onClick={() => {
                    setAutoPlay(false);
                    data && setCurPly((p) => Math.min(data.moves.length, p + 1));
                  }}
                >
                  ▶
                </button>
                <button
                  className="nav-btn"
                  title="Langkah Terakhir (ArrowDown)"
                  onClick={() => {
                    setAutoPlay(false);
                    data && setCurPly(data.moves.length);
                  }}
                >
                  ⏭
                </button>
                <button
                  className="nav-btn"
                  title="Putar Papan (F)"
                  onClick={() => setFlipped((f) => !f)}
                >
                  🔄
                </button>
              </div>
            </>
          )}
        </aside>
      </main>
      )}
      {/* FLOATING DRAGGED PIECE (Chess.com-style drag) */}
      {dragState?.isDragging && dragState.piece && (
        <img
          src={PIECE_SVG[dragState.piece]}
          alt={dragState.piece}
          className="drag-floating-piece"
          style={{ left: dragState.curX, top: dragState.curY }}
        />
      )}
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);
