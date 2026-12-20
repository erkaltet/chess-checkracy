# ChessCheckracy Local

Versi lokal / self-hosted dari ide situs game-review catur: import PGN atau
username Chess.com / Lichess, lalu Stockfish menganalisis tiap move di browser
kamu sendiri dan menghitung accuracy + klasifikasi move
(Brilliant / Great / Best / Excellent / Good / Book / Inaccuracy / Mistake / Blunder).

Ditulis ulang bersih (clean-room) dari hasil bedah perilaku situs aslinya —
bukan salinan kode/aset mereka. Tidak ada tracker, tidak ada donasi, tidak ada
aset Chess.com. Satu-satunya request keluar adalah yang kamu picu sendiri:
fetch daftar game dari API publik Chess.com / Lichess.

## Jalan lokal

Butuh http server kecil karena Stockfish jalan sebagai Web Worker
(browser memblokir worker dari `file://`):

```bash
cd chess-accuracy-local
python3 -m http.server 8000
# buka http://localhost:8000
```

## Deploy ke GitHub Pages

Push folder ini ke repo, lalu Settings → Pages → Deploy from branch (root).
Semua path relatif, jadi langsung jalan di `https://<user>.github.io/<repo>/`.

## Cara accuracy dihitung

Sama seperti formula publik Lichess yang dipakai situs aslinya:

- Win% dari centipawn: `50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)`
- Accuracy per move: `103.1668 * exp(-0.04354 * winPctLoss) - 3.1669`
- Accuracy pemain = rata-rata accuracy move-nya (move Book tidak dihitung)
- Klasifikasi dari win% loss: Best ≤1.2, Excellent ≤4, Good ≤8.5,
  Inaccuracy ≤14, Mistake ≤21, Blunder bila CPL ≥280 dan loss ≥22.
  Brilliant = pengorbanan materi ≥200cp yang tetap unggul ≥200cp.

Engine: Stockfish 19 Lite NNUE (WASM single-threaded, proyek stockfish.js
punya Chess.com) depth 12/15/18/21 dengan cap movetime 400/700/1100/1600 ms
per posisi. Situs aslinya memakai Stockfish 10 lama; yang ini jauh lebih
kuat dan cepat (terukur depth 17 dalam 700 ms di posisi middlegame).

## Vendor & lisensi

- `vendor/chess.min.js` — chess.js 0.10.3 (BSD-2-Clause)
- `vendor/stockfish-19-lite-single.js` + `.wasm` — Stockfish 19 Lite NNUE
  single-threaded dari npm `stockfish` 19.0.2 (GPLv3, lihat
  `vendor/STOCKFISH-LICENSE.txt`). Varian lite dipilih karena cuma ~1.8 MB;
  varian full ~94 MB. Single-threaded = tidak butuh header COOP/COEP,
  jadi jalan di GitHub Pages dan server lokal biasa.

Kode aplikasi di `index.html` bebas dipakai/diubah.

## Mode akurasi

- **Situs asli** — rata-rata sederhana ala chessaccuracy.pages.dev.
- **Lichess asli** — agregasi resmi Lichess: rata-rata dari volatility-weighted
  mean dan harmonic mean, plus +1 uncertainty bonus per move. Di game yang
  tenang dan bersih mode ini memang bisa menyentuh 99.
- **Chess.com CAPS2 (perkiraan)** — formula CAPS2 tertutup; ini kurva
  kalibrasi publik `max(0, 100 - 7.2 * wpLoss^1.75)`, Book = 100.
  Chess.com sendiri bilang mayoritas skor CAPS2 sekarang 50–95.
- **Skala 99 lama** — inflasi tampilan ala CAPS v1 yang dulu gampang 99.9:
  `100 - 100 * ((100-acc)/100)^1.6` (90→97.5, 80→92.4). Bukan lebih benar,
  cuma skalanya digeser.
- `vendor/pieces/*.svg` — set bidak Cburnett oleh Colin M.L. Burnett
  (GFDL / BSD, via Lichess lila), pengganti glyph dan bukan aset Chess.com.

## Fitur premium gratis (tanpa server)

- **Brilliant Finder**: sapu game Chess.com/Lichess dari username, saring pola
  pengorbanan (SEE) tanpa engine, konfirmasi Stockfish 19 lokal.
- **Advanced Stats**: hasil, per warna, per time control, opening tersering,
  akurasi rata-rata (bila API menyediakan).
- **Opening Explorer**: database master Lichess, klik move untuk menjelajah,
  papan bebas dua warna.
- **Daily Puzzle** Lichess + rating puzzle lokal.
- **Retry Mistakes**: main ulang posisi sebelum inaccuracy/mistake/blunder.
- Penjelasan coach per move, copy FEN, download PGN, explore posisi review.
