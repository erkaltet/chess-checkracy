/*
 * Brilliant Finder — saringan kandidat pengorbanan tanpa engine.
 * Konfirmasi akhirnya tetap Stockfish di index.html:
 * move harus (nyaris) best, posisi sesudahnya tidak buruk,
 * dan sebelumnya belum menang total. Definisi mengikuti Chess.com:
 * "a good piece sacrifice".
 */
(function (global) {
  "use strict";
  const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  const PIECE_NAME = { n: "Knight", b: "Bishop", r: "Rook", q: "Queen", p: "Pawn" };

  // SEE (static exchange evaluation) sederhana di satu kotak:
  // berapa materi yang bisa dimenangkan pihak yang menangkap duluan.
  function seeGain(chessAfter, square) {
    const gains = [];
    let board = new Chess(chessAfter.fen());
    let capturedVal = null;
    const target = board.get(square);
    if (!target) return 0;
    capturedVal = VAL[target.type];
    while (true) {
      const attackers = board.moves({ verbose: true })
        .filter(m => m.to === square && m.captured)
        .sort((a, b) => VAL[a.piece] - VAL[b.piece]);
      if (!attackers.length) break;
      const atk = attackers[0];
      gains.push(capturedVal);
      capturedVal = VAL[atk.piece];
      if (!board.move({ from: atk.from, to: atk.to, promotion: "q" })) break;
      if (board.game_over()) break;
    }
    // swap algorithm dari belakang
    let see = 0;
    for (let i = gains.length - 1; i >= 0; i--) see = gains[i] - Math.max(0, see);
    return see;
  }

  /*
   * Cari kandidat brilliant dari satu PGN untuk pemain `username`
   * (atau warna eksplisit lewat opts.color "w"/"b").
   * Return: [{moveIndex, moveNum, color, san, from, to, category,
   *           fenBefore, fenAfter, netLoss}]
   */
  function findCandidates(pgn, username, opts) {
    opts = opts || {};
    const parser = new Chess();
    if (!parser.load_pgn(pgn, { sloppy: true })) return [];
    const headers = parser.header();
    let userColor = opts.color || null;
    if (!userColor && username) {
      const u = username.toLowerCase();
      if ((headers.White || "").toLowerCase() === u) userColor = "w";
      else if ((headers.Black || "").toLowerCase() === u) userColor = "b";
    }
    if (!userColor) return [];

    const verbose = parser.history({ verbose: true });
    const chess = new Chess();
    const out = [];
    for (let i = 0; i < verbose.length; i++) {
      const mv = verbose[i];
      const fenBefore = chess.fen();
      const moved = chess.move(mv);
      if (!moved) break;
      if (mv.color !== userColor) continue;

      const isUnderpromo = !!mv.promotion && mv.promotion !== "q";
      if (mv.promotion === "q") continue; // promosi queen biasa, bukan pengorbanan
      const movedVal = VAL[mv.promotion || mv.piece];
      if (!isUnderpromo && movedVal < 300) continue;

      const capturedVal = mv.captured ? VAL[mv.captured] : 0;
      const see = chess.game_over() ? 0 : seeGain(chess, mv.to);
      const net = capturedVal - see; // perubahan materi bersih kalau ditangkap optimal
      if (!isUnderpromo && net > -200) continue;

      out.push({
        moveIndex: i + 1,
        moveNum: Math.floor(i / 2) + 1,
        color: mv.color,
        san: mv.san,
        from: mv.from,
        to: mv.to,
        category: isUnderpromo ? "Underpromotion" : (PIECE_NAME[mv.piece] || "Piece") + " Sacrifice",
        fenBefore,
        fenAfter: chess.fen(),
        netLoss: -net
      });
    }
    return out;
  }

  const api = { findCandidates, seeGain };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.BrilliantFinder = api;
})(typeof window !== "undefined" ? window : globalThis);
