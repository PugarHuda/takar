# Handoff: training adapter Track 2 di PC GTX 1660 Super

Dibuat 22 Des 2026. Deadline Part 2: **1 Jan 2027 23:59 UTC** (2 Jan 06:59 WIB).
Target: satu evaluator adapter **lora-v2** untuk family `ONCHAIN_TX_LOOKUP`, di atas foundation
MiniCheck-DeBERTa-v3-Large 512. Lalu adapter itu didaftarkan on-chain dan disubmit ke Track 2 (Evaluator Adapters).

Kenapa di PC itu: laptop ini cuma MX230 2 GB, HF Jobs butuh kredit (402), dan WSL laptop dibatasi 4 GB.
GTX 1660 Super (6 GB, tanpa tensor core) cukup untuk LoRA di model 435M dengan batch kecil dan gradient checkpointing.

> Cara paling gampang: buka Claude Code di PC itu, lalu bilang
> **"baca takar/ADAPTER-HANDOFF.md dan kerjakan dari langkah 1"**.

---

## 0. Yang harus ada di PC itu

| Kebutuhan | Cek | Catatan |
|---|---|---|
| Windows + driver NVIDIA terbaru | `nvidia-smi` di PowerShell | Driver Windows sudah membawa CUDA untuk WSL. **Jangan** install driver NVIDIA di dalam WSL |
| WSL2 + Ubuntu | `wsl -l -v` | Kalau belum ada: `wsl --install -d Ubuntu` (PowerShell admin), lalu restart |
| RAM WSL ≥ 10 GB | `free -g` di Ubuntu | Atur di `C:\Users\<kamu>\.wslconfig` (contoh di bawah), lalu `wsl --shutdown` |
| Disk ≥ 15 GB kosong | `df -h ~` | Foundation 1,74 GB + training base 1,74 GB + venv torch ±5 GB |
| Node.js ≥ 20, Git, GitHub CLI | `node -v`, `gh auth status` | Untuk registrasi dan push (di Windows) |

Contoh `.wslconfig` (sesuaikan RAM PC itu; sisakan ±4 GB untuk Windows):
```ini
[wsl2]
memory=12GB
processors=6
swap=8GB
```

Cek GPU terlihat dari WSL: `wsl -d Ubuntu -- nvidia-smi`. Harus muncul "GeForce GTX 1660 SUPER".

## 1. Clone repo (Windows, PowerShell)

```powershell
cd F:\
git clone https://github.com/PugarHuda/takar.git
cd takar
npm install
npm test          # harus ada "chainminers: 21 checks ok" dst.
```

`.env` **tidak ada di git**. Untuk langkah 7–8 butuh `AGENT_PRIVATE_KEY` (wallet `0x39D2…5Cd7E`, testnet).
Salin dari laptop ini lewat USB atau password manager, **jangan lewat chat/Discord**. Cukup baris ini:
```
AGENT_PRIVATE_KEY=0x...
RPC=https://ethereum-sepolia-rpc.publicnode.com
```

Data training sudah ada di repo: `evaluator/data/onchain/ONCHAIN_TX_LOOKUP_GENERAL.train.jsonl`
(dibuat oleh `scripts/onchain-material.mjs --split train`, dari transaksi yang **berbeda** dengan baris
yang dikirim ke eval pool (`*.pool.jsonl`), dibagi menurut paritas hash. Jangan latih dari file `.pool`.)

## 2. Siapkan kit training (di WSL Ubuntu)

```bash
sudo apt-get update && sudo apt-get install -y python3-venv python3-dev build-essential git curl
# Go 1.25.7+ (cek: go version). Kalau belum ada:
curl -fL https://go.dev/dl/go1.25.7.linux-amd64.tar.gz | sudo tar -C /usr/local -xz
echo 'export PATH=/usr/local/go/bin:$PATH' >> ~/.bashrc && source ~/.bashrc

cd ~
git clone https://github.com/telegraphprotocol/telegraph-wasm-baseline.git
cd telegraph-wasm-baseline
git checkout 702b82c89e62d7811e9764179a8ab7d2333a083a   # sama dengan yang dipakai Space
python3 -m venv .venv && . .venv/bin/activate
# PyTorch CUDA dulu, supaya requirements tidak menarik versi CPU:
pip install --upgrade pip
pip install torch --index-url https://download.pytorch.org/whl/cu124
pip install -r requirements.txt
python -c "import torch;print(torch.__version__, torch.cuda.is_available(), torch.cuda.get_device_name(0))"
#   -> harus True dan GTX 1660 SUPER

go build -o adapterbuild ./cmd/adapterbuild
go build -o adapterexec ./cmd/adapterexec
bash scripts/download-foundation.sh foundation --training-base     # ±3,5 GB, cek hash otomatis
```

Kalau Python di Ubuntu ≥ 3.13 dan torch belum ada wheel-nya, buat venv dengan 3.12:
`sudo apt install python3.12-venv` lalu `python3.12 -m venv .venv`.

## 3. Siapkan pairs dan cek kualitas data

```bash
cd ~/telegraph-wasm-baseline && . .venv/bin/activate
TAKAR=/mnt/f/takar        # repo yang di-clone di langkah 1 (sesuaikan drive)
python3 - <<'EOF'
import json, os
src = os.environ.get("TAKAR", "/mnt/f/takar") + "/evaluator/data/onchain/ONCHAIN_TX_LOOKUP_GENERAL.train.jsonl"
with open(src) as f, open("pairs.jsonl", "w") as out:
    n = 0
    for line in f:
        r = json.loads(line)
        out.write(json.dumps({k: r[k] for k in ("prompt", "truth", "chosen", "rejected")}) + "\n"); n += 1
print("pairs", n)
EOF
python -m float_runtime.train_adapter --intent ONCHAIN_TX_LOOKUP --data pairs.jsonl --check-data
```

`--check-data` harus **PASS**. Data berisi 523 pairs. Cek di laptop (22 Des): aturan "pilih yang token-nya paling mirip
reference" hanya benar **58%** di set ini (from/to tertukar 29/87, blok salah 30/75, status terbalik 37/76), jadi
peringatan copy-reference kemungkinan tidak muncul. Hanya "wrong_chain" (74/74) yang bisa ditebak dari kemiripan kata. Perhatikan peringatan "closest to the reference already solves the data".
Kalau muncul, itu tanda adapter bisa belajar menyalin reference. Laporkan ke Claude, nanti generator
diubah supaya kalimat `chosen` lebih jauh dari `truth`.

## 4. Train (6 GB VRAM)

Lihat dulu flag yang tersedia: `python -m float_runtime.train_adapter --help`. Untuk 6 GB, mulai dengan:
```bash
python -m float_runtime.train_adapter --intent ONCHAIN_TX_LOOKUP --data pairs.jsonl --out runs/ONCHAIN_TX_LOOKUP \
  --batch-size 2 --grad-accum 8 --max-length 384 --epochs 3 --lora-rank 8 --seed 42
```
**Penting:** nilai `--max-length` saat train HARUS sama dengan `--max-tokens` saat export (langkah 5), karena node
memotong input sesuai angka di package. Kalau train 384, export 384; kalau train 512, export 512.
(Flag di atas sudah dicek dengan `--help` kit commit 702b82c; gradient checkpointing aktif default. Input kita pendek: prompt ±250 karakter, truth ±300, jawaban ±250,
jadi 384 token cukup. Trainer melaporkan berapa input yang terpotong; idealnya 0.)

- CUDA out of memory → `--batch-size 1 --grad-accum 16`, atau `--max-length 320`.
- GTX 16xx dan fp16: kalau loss jadi NaN, matikan mixed precision (pakai fp32).
- Perkiraan waktu: ±1–3 jam untuk ±700 pairs × 3 epoch.

Hasil yang dicari di `runs/ONCHAIN_TX_LOOKUP/` (result json): `verdict: PASS`, pairwise accuracy jauh di
atas `length_baseline`. **Simpan file result itu**, karena isinya dipakai sebagai bukti baseline di submission.

## 5. Export dan validasi package

```bash
python tools/minicheck/export_adapter.py --peft runs/ONCHAIN_TX_LOOKUP/adapter \
  --manifest foundation/foundation.json --class judgment --intent ONCHAIN_TX_LOOKUP --max-tokens 384 \
  --out runs/ONCHAIN_TX_LOOKUP/ONCHAIN_TX_LOOKUP.safetensors

./adapterbuild lora --intent ONCHAIN_TX_LOOKUP --package runs/ONCHAIN_TX_LOOKUP/ONCHAIN_TX_LOOKUP.safetensors \
  --foundation foundation/foundation.json --score --engine foundation/foundation_engine.wasm \
  --engine-hash 7927d9c857e575ac21b3f2a7b6d5b2fa0d1af8f2c8dd68ef75078ff56ef9a5e8 | tee runs/ONCHAIN_TX_LOOKUP/adapterbuild.json
```
`adapterbuild` harus lolos dan mencetak **Keccak-256** (yang dipakai saat registrasi) dan SHA-256.

Uji lokal executor (opsional tapi bagus untuk bukti):
```bash
export FOUNDATION_MODEL_PATH=$PWD/foundation/foundation.json
export FOUNDATION_MODEL_HASH=ec915083f2861de46875bfafee1a9c93070d81d71a91cb22689a4adb4705b726
export FOUNDATION_MODEL_VERSION=minicheck-deberta-v3-large
export FOUNDATION_ENGINE_WASM_PATH=$PWD/foundation/foundation_engine.wasm
export FOUNDATION_ENGINE_WASM_HASH=7927d9c857e575ac21b3f2a7b6d5b2fa0d1af8f2c8dd68ef75078ff56ef9a5e8
./adapterexec --package runs/ONCHAIN_TX_LOOKUP/ONCHAIN_TX_LOOKUP.safetensors --listen 127.0.0.1:8080 &
curl -s -X POST localhost:8080/runnable -H 'content-type: application/json' -d '{"batch":[{"tokens":[1,100,200,2]}]}'
```

## 6. Masukkan artefak ke repo (supaya URL-nya permanen)

```bash
cp runs/ONCHAIN_TX_LOOKUP/ONCHAIN_TX_LOOKUP.safetensors $TAKAR/evaluator/
cp runs/ONCHAIN_TX_LOOKUP/*result*.json $TAKAR/evaluator/ONCHAIN_TX_LOOKUP.train-result.json
cp runs/ONCHAIN_TX_LOOKUP/adapterbuild.json $TAKAR/evaluator/ONCHAIN_TX_LOOKUP.adapterbuild.json
sha256sum $TAKAR/evaluator/ONCHAIN_TX_LOOKUP.safetensors
```
Lalu di Windows: `git add evaluator/ONCHAIN_TX_LOOKUP.* && git commit -m "ONCHAIN_TX_LOOKUP adapter (lora-v2)" && git pull --rebase && git push`.
Catat SHA commit-nya (`git log -1 --format=%H`). URL package:
`https://raw.githubusercontent.com/PugarHuda/takar/<SHA>/evaluator/ONCHAIN_TX_LOOKUP.safetensors`

## 7. Endpoint runnable di Hugging Face Space (gratis, CPU)

1. Buat Space baru: https://huggingface.co/new-space, owner `PugarHuda`, nama `takar-onchain-tx-evaluator`, SDK **Docker**, hardware **CPU basic (free)**, Public.
2. Upload `evaluator/space/Dockerfile` dan `evaluator/space/README.md` ke root Space.
3. Di Settings → Variables, tambahkan `PACKAGE_URL` (URL langkah 6) dan `PACKAGE_SHA256` (sha256 langkah 6).
4. Tunggu build (±10–20 menit karena mengunduh foundation), lalu tes:
   ```bash
   curl -s -X POST https://pugarhuda-takar-onchain-tx-evaluator.hf.space/runnable \
     -H 'content-type: application/json' -d '{"batch":[{"tokens":[1,100,200,2]}]}'
   ```
   Space gratis tidur setelah ±48 jam tanpa trafik, jadi buka/tes lagi saat masa validasi.

## 8. Registrasi on-chain (Windows, folder takar)

Bond adapter $5 test USDC. Wallet 0x39D2 punya ±9 tUSDC; kalau kurang, isi dari anjoman.ai/dashboard/faucet.
```powershell
node --env-file=.env scripts/register-adapter.mjs --prefix ONCHAIN_TX_LOOKUP --package evaluator/ONCHAIN_TX_LOOKUP.safetensors --url <URL langkah 6> --runnable https://pugarhuda-takar-onchain-tx-evaluator.hf.space/runnable --dry
# kalau simulasi lolos, ulangi tanpa --dry
```
Catat registration id dan tx-nya ke `PART2.md`. Status: `https://devnode.telegraphprotocol.com/api/wasm` (cari ONCHAIN_TX_LOOKUP).

## 9. Submission Track 2

Lewat submission API (Track `WASM`, Item = registration id, Account = `0x39D2…5Cd7E`), detailnya di `PART2.md`.
Isian wajib: `details.intent` (ONCHAIN_TX_LOOKUP), `details.version`, `details.baseline` (hasil langkah 4:
akurasi vs length baseline, dan jenis jawaban salah yang dilatih), `details.mcp` (bukti Telegraph MCP).
Claude di laptop utama yang menyiapkan skrip submit; cukup kirim registration id-nya.

---

## Ringkasan isi data training

Setiap baris = satu transaksi nyata (Ethereum, Base, Arbitrum, Polygon) yang dibaca dari node chain:
`prompt` (8 gaya pertanyaan), `truth` (fakta rujukan), `chosen` (jawaban benar dengan kata lain, 3 gaya),
`rejected` (satu kesalahan nyata yang dibuat miner, dirotasi): value dalam wei, from/to tertukar, blok salah,
sukses disebut gagal (dan sebaliknya), receipt pre-Byzantium disebut gagal, "masih pending",
chain salah, desimal bergeser, value dikarang.

## Kalau macet

- `download-foundation.sh` gagal hash → hapus folder `foundation/` dan ulangi; jangan pakai model lain.
- Trainer menolak base checkpoint → pastikan memakai `foundation/training-base/` dari release ini, bukan `lytang/MiniCheck` asli.
- `adapterbuild` bilang abi/format salah → pastikan export memakai `--class judgment` dan kit versi terbaru (`git pull` di kit).
