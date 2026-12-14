(function () {
  const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

  const PIECE_SVG = {
    K: "https://images.chesscomfiles.com/chess-themes/pieces/neo/150/wk.png",
    Q: "https://images.chesscomfiles.com/chess-themes/pieces/neo/150/wq.png",
    R: "https://images.chesscomfiles.com/chess-themes/pieces/neo/150/wr.png",
    B: "https://images.chesscomfiles.com/chess-themes/pieces/neo/150/wb.png",
    N: "https://images.chesscomfiles.com/chess-themes/pieces/neo/150/wn.png",
    P: "https://images.chesscomfiles.com/chess-themes/pieces/neo/150/wp.png",
    k: "https://images.chesscomfiles.com/chess-themes/pieces/neo/150/bk.png",
    q: "https://images.chesscomfiles.com/chess-themes/pieces/neo/150/bq.png",
    r: "https://images.chesscomfiles.com/chess-themes/pieces/neo/150/br.png",
    b: "https://images.chesscomfiles.com/chess-themes/pieces/neo/150/bb.png",
    n: "https://images.chesscomfiles.com/chess-themes/pieces/neo/150/bn.png",
    p: "https://images.chesscomfiles.com/chess-themes/pieces/neo/150/bp.png",
  };

  const PIECE_FIGURINE = {
    K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘",
  };

  const LABEL_INFO = {
    brilliant: { text: "Brilian", symbol: "!!", cls: "brilliant" },
    great: { text: "Hebat", symbol: "!", cls: "great" },
    best: { text: "Terbaik", symbol: "★", cls: "best" },
    good: { text: "Bagus", symbol: "✓", cls: "good" },
    book: { text: "Buku", symbol: "📖", cls: "book" },
    inaccuracy_minor: { text: "Cukup", symbol: "·", cls: "inaccuracy_minor" },
    inaccuracy: { text: "Kurang Akurat", symbol: "?!", cls: "inaccuracy" },
    mistake: { text: "Kesalahan", symbol: "?", cls: "mistake" },
    blunder: { text: "Blunder", symbol: "??", cls: "blunder" },
  };

  const DEPTH_CONFIG = {
    10: { timeLimit: 0.05, secPerPly: 0.03, label: "Sangat Cepat" },
    12: { timeLimit: 0.1, secPerPly: 0.05, label: "Cepat" },
    14: { timeLimit: 0.18, secPerPly: 0.09, label: "Rekomendasi" },
    16: { timeLimit: 0.3, secPerPly: 0.18, label: "Mendalam" },
    18: { timeLimit: 0.5, secPerPly: 0.35, label: "Tinggi" },
    20: { timeLimit: 0.85, secPerPly: 0.65, label: "Sangat Tinggi" },
    22: { timeLimit: 1.4, secPerPly: 1.15, label: "Master" },
    24: { timeLimit: 2.2, secPerPly: 1.85, label: "Maksimal" },
  };

  function getLabelInfo(label) {
    return LABEL_INFO[label] || { text: label || "-", symbol: "·", cls: "inaccuracy_minor" };
  }

  function formatSanWithFigurine(san) {
    if (!san) return "-";
    const first = san[0];
    return PIECE_FIGURINE[first] ? PIECE_FIGURINE[first] + san.slice(1) : san;
  }

  function parseFenBoard(fen) {
    const rows = fen.split(" ")[0].split("/");
    return rows.map((row) => {
      const cells = [];
      for (const char of row) {
        if (/\d/.test(char)) {
          for (let i = 0; i < Number(char); i++) cells.push(null);
        } else {
          cells.push(char);
        }
      }
      return cells;
    });
  }

  function applyUciToFen(fen, uci) {
    if (!fen || !uci || uci.length < 4) return fen;
    const parts = fen.split(" ");
    const matrix = parseFenBoard(fen);
    const fromFile = uci.charCodeAt(0) - 97;
    const fromRank = 8 - parseInt(uci[1], 10);
    const toFile = uci.charCodeAt(2) - 97;
    const toRank = 8 - parseInt(uci[3], 10);
    if (
      fromFile < 0 || fromFile > 7 || fromRank < 0 || fromRank > 7 ||
      toFile < 0 || toFile > 7 || toRank < 0 || toRank > 7
    ) return fen;

    let piece = matrix[fromRank][fromFile];
    if (!piece) return fen;
    const isWhite = piece === piece.toUpperCase();
    const targetPiece = matrix[toRank][toFile];

    if ((piece === "P" || piece === "p") && fromFile !== toFile && !targetPiece) {
      matrix[fromRank][toFile] = null;
    }
    if ((piece === "K" || piece === "k") && Math.abs(toFile - fromFile) === 2) {
      if (toFile === 6) {
        matrix[fromRank][5] = matrix[fromRank][7];
        matrix[fromRank][7] = null;
      } else if (toFile === 2) {
        matrix[fromRank][3] = matrix[fromRank][0];
        matrix[fromRank][0] = null;
      }
    }
    if (uci.length >= 5) {
      const promotion = uci[4];
      piece = isWhite ? promotion.toUpperCase() : promotion.toLowerCase();
    }
    matrix[fromRank][fromFile] = null;
    matrix[toRank][toFile] = piece;

    const boardStr = matrix.map((row) => {
      let line = "";
      let empty = 0;
      for (const cell of row) {
        if (!cell) {
          empty++;
        } else {
          if (empty > 0) {
            line += empty;
            empty = 0;
          }
          line += cell;
        }
      }
      if (empty > 0) line += empty;
      return line;
    }).join("/");
    const nextTurn = parts[1] === "w" ? "b" : "w";
    return `${boardStr} ${nextTurn} ${parts[2] || "-"} - ${parts[4] || "0"} ${parts[5] || "1"}`;
  }

  function getCapturedAndMaterial(fen) {
    const boardPart = (fen || START_FEN).split(" ")[0];
    const startCounts = { Q: 1, R: 2, B: 2, N: 2, P: 8, q: 1, r: 2, b: 2, n: 2, p: 8 };
    const currentCounts = { Q: 0, R: 0, B: 0, N: 0, P: 0, q: 0, r: 0, b: 0, n: 0, p: 0 };
    const values = { Q: 9, R: 5, B: 3, N: 3, P: 1, q: 9, r: 5, b: 3, n: 3, p: 1 };
    for (const char of boardPart) {
      if (currentCounts[char] !== undefined) currentCounts[char]++;
    }

    const missingPieces = (pieces) => pieces.flatMap((piece) =>
      Array(Math.max(0, startCounts[piece] - currentCounts[piece])).fill(piece)
    );
    const materialFor = (pieces) =>
      pieces.reduce((total, piece) => total + currentCounts[piece] * values[piece], 0);
    const whiteMaterial = materialFor(["Q", "R", "B", "N", "P"]);
    const blackMaterial = materialFor(["q", "r", "b", "n", "p"]);

    return {
      white: {
        captured: missingPieces(["q", "r", "b", "n", "p"]),
        adv: whiteMaterial > blackMaterial ? whiteMaterial - blackMaterial : 0,
      },
      black: {
        captured: missingPieces(["Q", "R", "B", "N", "P"]),
        adv: blackMaterial > whiteMaterial ? blackMaterial - whiteMaterial : 0,
      },
    };
  }

  function evalText(cp) {
    if (cp === undefined || cp === null) return "0.0";
    if (Math.abs(cp) >= 9000) return cp > 0 ? "M" : "-M";
    const value = cp / 100;
    return (value > 0 ? "+" : "") + value.toFixed(1);
  }

  function evalWhitePercent(cp) {
    if (cp === undefined || cp === null) return 50;
    const clamped = Math.max(-1000, Math.min(1000, cp));
    return 50 + 50 * (2 / (1 + Math.exp(-0.004 * clamped)) - 1);
  }

  function sqToCoords(sq, flipped) {
    if (!sq || sq.length < 2) return null;
    const file = sq.charCodeAt(0) - 97;
    const rank = 8 - parseInt(sq[1], 10);
    const col = flipped ? 7 - file : file;
    const row = flipped ? 7 - rank : rank;
    return { col, row, x: (col + 0.5) * 12.5, y: (row + 0.5) * 12.5 };
  }

  function countPgnPlies(pgnText) {
    if (!pgnText) return 60;
    const body = pgnText
      .replace(/\[[^\]]*\]/g, " ")
      .replace(/\{[^}]*\}/g, " ")
      .replace(/\d+\.(\.\.)?/g, " ")
      .replace(/(1-0|0-1|1\/2-1\/2|\*)/g, " ")
      .trim();
    if (!body) return 60;
    return Math.max(10, body.split(/\s+/).filter(Boolean).length);
  }

  function formatDuration(sec) {
    const seconds = Math.max(1, Math.round(sec));
    if (seconds < 60) return `~${seconds} dtk`;
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return remainder > 0 ? `~${minutes} mnt ${remainder} dtk` : `~${minutes} mnt`;
  }

  window.ChessCore = {
    START_FEN,
    PIECE_SVG,
    PIECE_FIGURINE,
    LABEL_INFO,
    DEPTH_CONFIG,
    getLabelInfo,
    formatSanWithFigurine,
    parseFenBoard,
    applyUciToFen,
    getCapturedAndMaterial,
    evalText,
    evalWhitePercent,
    sqToCoords,
    countPgnPlies,
    formatDuration,
  };
})();
