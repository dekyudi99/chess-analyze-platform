# ♞ Chess Analysis Studio

Platform web analisis catur, latihan taktik dari kesalahan sendiri, eksplorasi teori pembukaan, dan tanding melawan **Stockfish** yang dibangun dengan **FastAPI + Python-Chess** di backend dan **React** di frontend.

---

## ✨ Fitur Utama

### 1. 🏠 Beranda (Dashboard) & Riwayat Analisis Tersimpan
- Antarmuka bersih yang memisahkan 4 mode utama: **Analisis Game**, **Lawan Stockfish**, **Eksplorasi Bebas**, dan **Kamus Pembukaan**.
- **Riwayat Analisis Lokal (`localStorage`):** Hasil analisis tersimpan otomatis di browser (hingga 8 game terakhir) sehingga tetap ada meski halaman di-refresh (`F5`).

### 2. 📊 Analisis Pertandingan & Pelatih AI (Game Review)
- **Tarik Game Online:** Ambil langsung 20 pertandingan terakhir dari username **Chess.com** atau **Lichess** tanpa copy-paste PGN manual, atau tempel PGN secara manual.
- **Progress Real-Time (SSE Streaming):** Menampilkan kemajuan analisis Stockfish secara langsung per langkah (`Depth 10` hingga `Depth 24`) dengan multi-threading CPU otomatis.
- **Klasifikasi Langkah Lengkap (Rumus Win% Lichess):** `!! Brilian`, `! Hebat`, `★ Terbaik`, `✓ Bagus`, `📖 Buku`, `· Cukup`, `?! Kurang Akurat`, `? Kesalahan`, dan `?? Blunder`.
- **Panah Saran & Balasan (Termasuk Bentuk `L` untuk Kuda):**
  - 🟢 Panah Hijau untuk langkah terbaik yang seharusnya dimainkan.
  - 🔴 Panah Merah putus-putus untuk balasan terbaik lawan berikutnya.
- **Pelatih Catur Bahasa Indonesia:** Penjelasan konteks taktis/strategis di setiap langkah, lengkap dengan status hasil akhir pertandingan (Skakmat, Menyerah, Seri, Kehabisan Waktu).
- **Statistik Lengkap:** Estimasi **Rating Performa (*Game Rating*)**, akurasi per fase (**Opening · Middlegame · Endgame**), grafik evaluasi interaktif, bidak yang sudah dimakan, serta **Ekspor / Salin PGN Berkomentar**.

### 3. 🧩 Mode Latihan Perbaiki Kesalahan (*Retry Mistakes*)
- Muncul otomatis setelah game selesai dianalisis.
- Mengubah semua langkah `? Kesalahan` dan `?? Blunder` dari permainanmu menjadi teka-teki interaktif lengkap dengan petunjuk bertahap.

### 4. 🤖 Bermain Melawan Stockfish AI
- **6 Tingkat Kesulitan:** Pemula (`~800 Elo`) hingga Grandmaster (`Maksimal / 3200+`).
- Bisa memilih warna **Putih** atau **Hitam**, mulai dari **Papan Awal** atau **lanjut dari posisi game yang sedang dianalisis**.
- Mendukung **Drag & Drop ala Chess.com**, pilihan **Promosi Pion** (`Menteri`, `Benteng`, `Gajah`, `Kuda`), Undo, Saran Langkah, Menyerah, dan tombol **🚀 Analisis Game Ini** setelah selesai bertanding.

### 5. 🧠 Papan Eksplorasi Bebas (*What-If*) & 📖 Kamus 3.865 Pembukaan
- **Top 3 Variasi Stockfish (*Multi-PV*):** Gerakkan bidak secara bebas untuk menguji variasi alternatif dan melihat 3 jalur terbaik mesin secara *real-time*.
- **Database Pembukaan Resmi Lichess (`3.865` Variasi ECO A00–E99):** Pencarian cepat pembukaan, pratinjau posisi di papan, cabang kelanjutan teori, dan persentase menang/seri/kalah Grandmaster (via Lichess Masters Explorer).

---

## 📁 Struktur Proyek

```text
chess-platform/
├── backend/
│   ├── app.py                  # Pembuatan aplikasi FastAPI & static frontend
│   ├── config.py               # Konfigurasi Stockfish dan direktori frontend
│   ├── schemas.py              # Request model Pydantic yang dipakai API
│   ├── http_errors.py          # Penyatuan pemetaan error HTTP
│   ├── routers/
│   │   ├── analysis.py         # Endpoint analisis, explore, dan play
│   │   ├── games.py            # Endpoint pengambilan game online
│   │   ├── openings.py         # Endpoint pencarian dan explorer pembukaan
│   │   └── tts.py              # Endpoint sintesis suara
│   ├── analyzer.py             # Mesin analisis Stockfish, Multi-PV, & Play vs AI
│   ├── openings.py             # Indeks 3.865 pembukaan ECO A00-E99
│   ├── openings_compiled.json  # Database EPD/Tree pembukaan terkompilasi
│   ├── importer.py             # Penarik game dari API Chess.com & Lichess
│   └── requirements.txt        # Dependensi Python (fastapi, uvicorn, python-chess)
├── frontend/
│   ├── index.html              # Entry point React (Babel standalone)
│   ├── app.jsx                 # Komponen UI dan state aplikasi utama
│   ├── js/
│   │   ├── chess-core.js       # Konstanta dan utilitas FEN/papan/evaluasi
│   │   ├── history.js          # Penyimpanan riwayat analisis di localStorage
│   │   ├── api-client.js       # Helper fetch JSON agar pemanggilan API konsisten
│   │   └── audio.js            # Sintesis suara langkah catur
│   ├── style.css               # Tema gelap modern ala Chess.com
│   └── favicon.svg             # Ikon kuda catur
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── .gitignore
└── README.md
```

## Arsitektur & Konvensi Maintenance

- **Backend dipisahkan per tanggung jawab:** model request berada di `schemas.py`, konfigurasi di `config.py`, dan endpoint dikelompokkan di `backend/routers/`.
- **Frontend dipisahkan per domain:** logika papan dan evaluasi ada di `frontend/js/chess-core.js`, riwayat di `history.js`, HTTP di `api-client.js`, dan audio di `audio.js`.
- **Prinsip DRY:** fungsi umum dipanggil melalui modul bersama, bukan ditulis ulang pada komponen atau endpoint.
- Tambahkan endpoint baru pada router domain yang sesuai, bukan langsung menumpuknya di `backend/app.py`.
- Tambahkan utilitas UI reusable pada `frontend/js/` atau komponen terpisah sebelum menambahkan logika salinan ke `app.jsx`.

---

## 🚀 Cara Menjalankan

### Cara 1: Menggunakan Docker (Direkomendasikan untuk Komunitas / Server)
Pastikan [Docker](https://www.docker.com/) sudah terpasang, lalu jalankan 1 perintah di dalam folder `chess-platform`:

```bash
cd chess-platform
docker compose up --build -d
```

Setelah selesai build, buka browser di **http://localhost:8000**.  
Untuk menghentikan container:
```bash
docker compose down
```

---

### Cara 2: Langsung di Linux (Ubuntu / Debian)
```bash
# 1. Pasang Stockfish & Python venv
sudo apt update && sudo apt install -y stockfish python3-venv python3-pip

# 2. Masuk ke backend & pasang dependensi
cd chess-platform/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# 3. Jalankan server (path /usr/games/stockfish terdeteksi otomatis)
uvicorn app:app --host 0.0.0.0 --port 8000
```
Buka **http://localhost:8000** (atau `http://IP-SERVER:8000`).

---

### Cara 3: Langsung di Windows (PowerShell)
1. Unduh Stockfish Windows dari [stockfishchess.org](https://stockfishchess.org/download/) (atau letakkan binary `.exe` di folder `../stockfish/`).
2. Jalankan backend:
```powershell
cd chess-platform\backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt

# Opsional jika file stockfish.exe berada di lokasi lain:
# $env:STOCKFISH_PATH="C:\path\ke\stockfish.exe"

uvicorn app:app --reload
```
3. Buka **http://127.0.0.1:8000** di browser.
