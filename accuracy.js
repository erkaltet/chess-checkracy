/*
 * Cara akurasi ChessAccuracy (hasil bedah REA, 2026-12-20).
 *
 * Ini BUKAN rumus resmi Chess.com (punya mereka tertutup). Situs itu
 * meniru rasa Chess.com memakai formula publik Lichess:
 *   1. Eval centipawn Stockfish -> Win% (sigmoid)
 *   2. Win% yang hilang per move -> accuracy per move (eksponensial)
 *   3. Accuracy pemain = rata-rata sederhana, move Book tidak dihitung
 *   4. Klasifikasi move dari besar Win% loss (+ heuristik Brilliant/Great)
 */
(function (global) {
  "use strict";

  // 1) Centipawn (dari sudut pandang pemain yang bergerak) -> Win% 0..100
  function winPct(cp) {
    return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  }

  // 2) Accuracy satu move dari Win% yang hilang (0..100)
  function moveAccuracy(wpLoss) {
    return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * wpLoss) - 3.1669));
  }

  /*
   * 3) Klasifikasi satu move.
   * input: {
   *   isBook,        // masih di opening book (di situs asli: 10 ply pertama
   *                  // yang cocok daftar opening & belum pernah blunder dkk)
   *   isBest,        // SAN move == SAN best move engine sebelum move
   *   cpl,           // centipawn loss, >= 0
   *   wpLoss,        // Win% loss, >= 0
   *   matDiff,       // perubahan selisih materi pemain (cp); negatif = korban
   *   moverEvalAfter,// eval sesudah move dari sudut pandang pemain (cp)
   *   captured, isCheck
   * }
   */
  function classifyMove(m) {
    let cls;
    if (m.isBook) cls = "book";
    else if (m.matDiff <= -200 && m.moverEvalAfter >= 200 && m.wpLoss <= 2) cls = "brilliant";
    else if (m.isBest || m.wpLoss <= 1.2) cls = "best";
    else if (m.wpLoss <= 4) cls = "excellent";
    else if (m.wpLoss <= 8.5) cls = "good";
    else if (m.wpLoss <= 14) cls = "inaccuracy";
    else if (m.wpLoss <= 21) cls = "mistake";
    else if (m.cpl >= 280 && m.wpLoss >= 22) cls = "blunder";
    else cls = "mistake";
    // Great = Best yang juga capture/check dan CPL-nya nol persis
    if (!m.isBook && cls === "best" && m.cpl === 0 && (m.captured || m.isCheck)) cls = "great";
    return cls;
  }

  /*
   * 4) Accuracy satu pemain dari daftar move-nya.
   * moves: [{ cls, wpLoss }] — move Book dilewati.
   * Kalau tidak ada move yang dihitung, situs asli memakai 75.0.
   */
  function playerAccuracy(moves) {
    const counted = moves.filter(m => m.cls !== "book");
    if (!counted.length) return 75.0;
    const sum = counted.reduce((s, m) => s + moveAccuracy(m.wpLoss), 0);
    return Math.max(0, Math.min(100, Math.round((sum / counted.length) * 10) / 10));
  }

  // Bonus di situs asli: "Est. Rating" dari Elo asli + accuracy game ini.
  function estRating(eloRaw, acc) {
    const elo = parseInt(eloRaw, 10);
    if (isNaN(elo) || elo <= 0) return Math.round((400 + acc * 16) * 0.8);
    const scale = Math.max(0.25, Math.min(1.2, elo / 1200));
    const delta = acc >= 80 ? (100 + Math.min(200, (acc - 80) * 10)) * scale
      : acc >= 70 ? ((acc - 70) * 10) * scale
      : (-100 - Math.min(200, (70 - acc) * 10)) * scale;
    return Math.max(100, Math.round(elo + delta));
  }


  // --- Mode tambahan ---
  // Lichess beneran: rata-rata dari (volatility-weighted mean, harmonic mean).
  // cps = eval tiap posisi dari sudut Putih, termasuk posisi awal (0).
  function lichessGameAccuracy(cps) {
    const wps = cps.map(cp => winPct(Math.max(-1000, Math.min(1000, cp))));
    const windowSize = Math.max(2, Math.min(8, Math.floor((cps.length - 1) / 10)));
    const windows = [];
    for (let i = 0; i < Math.min(windowSize, wps.length) - 2; i++) windows.push(wps.slice(0, windowSize));
    for (let i = 0; i + windowSize <= wps.length; i++) windows.push(wps.slice(i, i + windowSize));
    const stdev = xs => {
      const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
      return Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
    };
    const weights = windows.map(w => Math.max(0.5, Math.min(12, stdev(w))));
    const per = { w: [], b: [] };
    for (let i = 0; i + 1 < wps.length; i++) {
      const color = i % 2 === 0 ? "w" : "b";
      const before = color === "w" ? wps[i] : 100 - wps[i];
      const after = color === "w" ? wps[i + 1] : 100 - wps[i + 1];
      // Lichess asli menambah +1 "uncertainty bonus"
      const acc = after >= before ? 100 : Math.max(0, Math.min(100, moveAccuracy(before - after) + 1));
      per[color].push({ acc, weight: weights[i] ?? 0.5 });
    }
    const agg = list => {
      if (!list.length) return 75.0;
      const weighted = list.reduce((s, x) => s + x.acc * x.weight, 0) / list.reduce((s, x) => s + x.weight, 0);
      const harmonic = list.length / list.reduce((s, x) => s + 1 / Math.max(1, x.acc), 0);
      return Math.round(((weighted + harmonic) / 2) * 10) / 10;
    };
    return { w: agg(per.w), b: agg(per.b) };
  }

  // Perkiraan CAPS2 Chess.com (formula aslinya tertutup; kurva ini hasil
  // kalibrasi publik terhadap game review Chess.com, error rata-rata ~4 poin).
  // moves: [{ cls, wpLoss }] — Book dihitung 100.
  function caps2Accuracy(moves) {
    if (!moves.length) return 75.0;
    const sum = moves.reduce((s, m) =>
      s + (m.cls === "book" ? 100 : Math.max(0, 100 - 7.2 * Math.pow(m.wpLoss, 1.75))), 0);
    return Math.round((sum / moves.length) * 10) / 10;
  }

  // Skala lama ala CAPS v1 yang gampang menyentuh 99: ini inflasi tampilan,
  // bukan pengukuran yang lebih benar. 90 -> 97.5, 80 -> 92.4, 70 -> 85.4.
  function scale99(acc) {
    return Math.round((100 - 100 * Math.pow((100 - acc) / 100, 1.6)) * 10) / 10;
  }

  const api = { winPct, moveAccuracy, classifyMove, playerAccuracy, estRating, lichessGameAccuracy, caps2Accuracy, scale99 };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.ChessAccuracy = api;
})(typeof window !== "undefined" ? window : globalThis);
