# Handoff — Takar Trade Assurance (diperbarui 27 Nov 2026, 13:15 WIB)

> **Update 27 Nov:** kedua kasus SETTLED. Praman second 24 Nov 05:32 UTC (tx 0x28d3ff9c… v5, 0x976d78bb… v4). Finalize 27 Nov oleh wallet burner `0xf95f01c73b3ce68473B0FF48643367fD5443244e` (finalize permissionless; key di `.env` sebagai `FINALIZER_KEY`, diisi faucet Google Cloud): kasus 1 `0x82aa3076…dd32` (supplier 1.0), kasus 2 `0x78876aca…a6c5` (0.96 / 0.04, bond supplier 0.5 → buyer). `.env` lama TIDAK ada di device ini (key resolver tertinggal di device Indonesia); `vercel env pull` mengembalikan nilai kosong. **27 Nov sore:** `AGENT_PRIVATE_KEY` di device ini = Rabby "hackathon testing" `0xdbE1096badDcAbD27e89B3D9a11F13Bd39449e09` (bukan resolver; hanya bisa bayar miner/open/check). Deal 2 (v4) = ronde HOLD (MEGASTAR 61 km di laut), tidak bisa di-propose dari key ini; buyer bisa reclaim setelah GRACE. Invoice miner 302 error 404 → pakai `TAKAR_INVOICE_MINERS=7455,6164`. Video: `video/make-trade.mjs` + komposisi `Trade` → `media/takar-trade-assurance.mp4`.

Melanjutkan kerja di device lain. Semua angka di bawah dicek on-chain pada 24 Nov 2026 ~07:10 WIB.

## 1. Setup di device baru

```bash
git clone https://github.com/PugarHuda/takar.git
cd takar
npm install                     # Node >= 20
# .env TIDAK ada di git. Salin manual dari device lama (USB / password manager), jangan lewat chat/Discord.
npm test                        # harus lolos: "trade: 20 checks ok", "trade payable: 6 checks ok", dst.
vercel login && vercel link     # pilih project "takar-outcome" (team_NdlwQPgRp4Fn2WzyuKh1BLB2)
```

Deploy situs: `vercel deploy --prod --yes` dari folder `takar/`, domain `https://takar-telegraph.vercel.app`.
Ingat: batas 100 deploy/hari. Jangan jalankan `agent/deploy.mjs` (itu deploy kontrak, makan USDC).

### Isi `.env` yang dibutuhkan (nama saja, nilai ada di device lama)

| Key | Untuk apa |
|---|---|
| `AGENT_PRIVATE_KEY` | Resolver 1 Takar: propose, bayar bukti dari miner |
| `SERVER_PAYER_KEY` | Resolver 2 Takar: second hanya untuk deal yang tidak dipersengketakan |
| `TAKAR_COUNTERPARTY_KEY` | Wallet supplier (demo) |
| `TAKAR_BUYER_KEY` | Wallet buyer (demo) |
| `TAKAR_RESOLVER3_KEY`, `TAKAR_SIGNING_KEY`, `TAKAR_ANCHOR_KEY` | Fitur lain Takar (attest/anchor) |
| `RPC` | `https://ethereum-sepolia-rpc.publicnode.com` |
| `TELEGRAPH_NODE` | `https://devnode.telegraphprotocol.com` |
| `TAKAR_SETTLE4P` | `0x310275e6D66818E068245326bB9e398822304248` (kasus 1). **Perhatian:** di `.env` ada dua baris `TAKAR_SETTLE4P`; yang terakhir (0x3102…) yang dipakai. |
| `TAKAR_SETTLE5` | `0xa6D0482cBF29FE43fB644F33f7a020766AF4A42B` (kasus 2) |
| `SUMOPOD_API_KEY`, `SUMOPOD_MODEL`, `TROVE_USERNAME` | Layanan lain |

## 2. Status saat ini

Halaman: https://takar-telegraph.vercel.app/trade.html — log: `receipts/trade-assurance/log.jsonl`, bukti per ronde: `receipts/trade-assurance/deal-*.json`.

| Kasus | Kontrak | Deal | State | Approvals | Menunggu |
|---|---|---|---|---|---|
| 1. Ferry MEGASTAR Tallinn→Helsinki | TakarSettle4 panel `0x3102…4304` | id 1 | proposed, **PAY** | 1/2 | Kursi Praman |
| 2. Sengketa kuantitas 1000 vs 960 | TakarSettle5 `0xa6D0…A42B` (Sourcify verified) | id 0 | proposed, **payout 0.96**, supplier dispute | 2/3 | Kursi Praman |

- Kursi Praman (resolver independen, tim lain, Discord `@antikunpiece`): `0x98021b20Efdb7ae2C57366010a6E0fDE207b4466`.
- Hash yang perlu di-`second` Praman:
  - Kasus 2: `second(0, 0x5a328eb1b97a5bc02f7df0908ca147c30a8b88ac298f5ba7e209eba719b1c4f2)` di TakarSettle5
  - Kasus 1: `second(1, 0x8f4d39493e214e5e5a5a1f6ae92779895aa9935140e6ed5295c213b40d3efcf2)` di TakarSettle4 panel
- Setelah Praman second: dispute window 10 menit, lalu `finalize`.
- Hasil yang diharapkan kasus 2: supplier 0.96 USDC, buyer 0.04, bond supplier (0.5) pindah ke buyer.

### Kenapa kasus 1 berakhir di panel
Ronde 1–2: kapal di laut + miner invoice tidak sepakat. Ronde 3: kapal sandar, ChainSight (302) menolak karena tanggal tidak ada / beda. Ronde 4: TradeWire (7455) cocok, ChainSight tidak menjawab. Jadi REVIEW → `panel` dengan proposal PAY + alasan tertulis. Key kedua Takar sengaja tidak ikut back review-nya sendiri.

## 3. Perintah

```bash
node --env-file=.env scripts/trade-assurance.mjs status            # kasus 1 (v4)
node --env-file=.env scripts/trade-assurance.mjs status --v5       # kasus 2 (v5)
node --env-file=.env scripts/trade-assurance.mjs finalize --id 1         # kasus 1, setelah window lewat
node --env-file=.env scripts/trade-assurance.mjs finalize --id 0 --v5    # kasus 2
# lainnya: setup | open | check --id N [--ledger "..."] | dispute --id N --as buyer|supplier | panel --id N --file ... --decision pay|refund --reason "..."
```

Miner: kapal 8818818 (Quay) + 70068 (VesselWire); invoice 7455 (TradeWire) + 302 (ChainSight); sanksi 9002, 710637/302 + OFAC Praman (MCP).
`check` dan `panel` **membayar miner dengan USDC sungguhan** (testnet node) — jalankan hanya kalau memang perlu ronde baru.

## 4. Komunikasi (sudah terkirim 24 Nov 07:05–07:06 WIB)

- DM Praman: https://discord.com/channels/@me/1574576204919472178 — detail kedua kasus + hash `second`.
- #hackathon (Telegraph Protocol): mention @antikunpiece minta cek DM. Aturan channel: tanpa link.
- DM Ahmed Ali: https://discord.com/channels/@me/1574355744709677127 — update progres; dijanjikan link tx settlement begitu jadi. **Progres selanjutnya dikirim ke DM Ahmed.**
- Thread showcase Takar: `<#1573302748940869652>`.
- Pesan keluar: draft dulu, bahasa Inggris, gaya singkat. Balas Praman = jangan otomatis, laporkan dulu ke user.

## 5. Watcher

Di device lama ada cron sesi Claude Code (`:13` dan `:43` tiap jam) yang mati kalau sesi ditutup. Di device baru, pasang ulang (minta Claude: "pasang watcher Trade Assurance") dengan tugas:
cek `status` + `status --v5`; kalau approvals sudah cukup dan `finalizesAt` lewat → `finalize`, deploy, commit + push, kirim link tx ke DM Ahmed, kabari user; cek juga balasan di DM Praman (lapor saja, jangan balas).
**Matikan watcher di device lama** supaya tidak dobel finalize/DM.

## 6. Belum selesai / TODO

1. ~~Rapikan langkah panel di trade.html~~ — selesai, live & di-push (commit caa315d).
2. ~~Tunggu Praman second → finalize kedua kasus → DM Ahmed link tx.~~ — selesai 27 Nov.
3. Kasus 1 belum punya ronde **HOLD** (kapal di laut, semua cek lain beres). Tambahkan saat MEGASTAR berlayar lagi (sandar ±1 jam sebelum berangkat; putaran Tallinn–Helsinki ±4 jam).
4. Video walkthrough kedua kasus, dibuat setelah settlement.
5. Heads-up ke operator miner 6164 (INVOICE_LEDGER_RECONCILE) sudah disebut di DM Praman: ledger total dibaca sebagai harga satuan (USD 12.40).
6. Season II Telegraph berakhir **1 Des 2026** — lihat `../SUBMISSION-S2.md` dan `../S2-ANALYSIS.md` (di luar repo ini, ikut disalin kalau perlu).

## 7. Perubahan terakhir (sudah live & di-push)

`trade.html`: langkah "Review goes to the panel" hanya menampilkan proposal + alasan (blockquote) + tx, tanpa mengulang tabel bukti; "Waiting for the outside seat" membedakan review call (2 dari 3) dan deal yang di-dispute (TakarSettle5: 3 dari 3). Tidak ada perubahan lokal yang tertinggal.

## 8. Update 27 Nov 2026 (Singapore, device baru)

- Kasus 1 & 2 **settled** (finalize oleh burner `0xf95f…244e`). Deal 2 (v4) = order HOLD: buka 06:53 UTC, ronde HOLD 06:55 dan 07:39 (bukti lengkap), buyer `0x8Aa8…664d`, supplier = burner. Tidak bisa di-propose dari device ini (Rabby `0xdbE1…9e09` bukan resolver); buyer bisa reclaim mulai 4 Des.
- Fitur baru di `lib/trade.mjs` + `scripts/trade-assurance.mjs`: port record Portnet (Digitraffic), identitas supplier 731005 (`--require-lei`), keterlambatan (`--deliver-by`), dokumen bertanda tangan EIP-712 (`sign --doc grn|invoice`, `terms.signedDocs`), `replay()` + `scripts/case-file.mjs --signals` (12 ronde, 73 signal OK).
- Keeper: `scripts/keeper.mjs` + `.github/workflows/keeper.yml`. **Butuh secret** `TAKAR_KEEPER_KEY` (nilai = `FINALIZER_KEY` di `.env`): jalankan sendiri `gh secret set TAKAR_KEEPER_KEY`.
- Video `media/takar-trade-assurance.mp4` (3:00) dari `video/make-trade.mjs` + komposisi `Trade`.
- Discord terkirim (semua reply + quote): Ahmed DM (link + video), Praman DM (konfirmasi, koreksi $80k, 6164), thread Alibaba (final + video), Anthony DM (evidence yang dibutuhkan), Hellheim (cara sitasi). Menunggu balasan Anthony untuk integrasi Countersign.
- anjoman.ai: login via Rabby sudah, form submit terisi tapi **belum di-submit** (cek dulu apakah sudah pernah submit dari device lama).
- `.env` di device ini: AGENT_PRIVATE_KEY = Rabby testing; TAKAR_INVOICE_MINERS=7455,6164 dipakai karena 302 error 404.

## 9. Update 27 Nov sore (lanjutan)

- `.env` di device ini: `AGENT_PRIVATE_KEY` = key agent asli `0x39D2…5Cd7E` (resolver 1, dari device Indonesia). `RABBY_TEST_KEY` = Rabby `0xdbE1…9e09` (kursi kedua Takar di TakarSettle6). Resolver 2 lama `0x9cBD…` masih di device Indonesia.
- **TakarSettle6** `0x789844606ca3c8693E2cEbf2e1B065314F1E8013` (Sourcify exact): arrival record, `confirm`, `autoRelease` (`--v6`, `open --accept-window`, `arrive`, `confirm`, `release`). Deal 1 = buyer confirm (settled). Deal 0 = menunggu MEGASTAR sandar (cron sesi 23:56 WIB `arrive`, 00:43 WIB release + Solana settle).
- **Solana leg** `scripts/solana-leg.mjs` (devnet, keypair di `.solana/`, git-ignored): lock/settle mengikuti keputusan Sepolia, memo berisi case + tx + sha256 berkas kasus. v5-0 dan v6-1 sudah di-mirror; v6-0 terkunci.
- Fitur lain: penalti telat (`--late-penalty`, v5/v6), sertifikat inspeksi (`--inspector`, `sign --doc inspection`), Countersign (`--countersign <memo>`), hash signal dihitung ulang (73/73), takar-mcp 0.6.0 (3 tool baru; **belum di-publish**, butuh `npm login`).
- Keeper (GitHub Actions) pakai wallet khusus `0x6C19…e0F8`, secret `TAKAR_KEEPER_KEY` sudah di-set; juga auto-release v6.
- anjoman: "Takar" (Agents, Live) + "Takar Trade Assurance" (Commerce, in review).
- X: thread 2126225108406767789. Akun Premium → post berikutnya satu post panjang (setelah video v2).
- Deal 2 (v4, HOLD): cron 23:47 WIB → kalau sandar, propose PAY dan tunggu second Praman (Praman sudah diberi tahu).

## 10. Update 29 Nov (pagi UTC)

- MEGASTAR **tidak singgah di Helsinki 29 Nov–14 Des** (Portnet). TakarSettle4 deal 2 + TakarSettle6 deal 0 (MEGASTAR) tetap open/HOLD; buyer reclaim setelah GRACE.
- **Finlandia** (Eckerö, IMO 9214379) dipakai: TakarSettle6 deal 2 → arrival dicatat (AIS + Portnet 3403830) → buyer diam → **auto-release** `0xf3e1cf4f…` → program Solana bayar sama (2/3 attestor).
- Program Solana non-kustodial `takar_escrow` **9TB4j4rce2Tk2PZy8XVajaZxAsqxCW3hJKqPhroSzD9k** (devnet), keypair program `.solana/takar_escrow-program.json`, attestor = `.solana/escrow.json`, `attestor2`, `attestor3` (kursi mitra). CLI: `node solana/escrow.mjs open|settle|check|status --case vX-N`.
- Countersign: memo HOLD Anthony untuk PO-7781 di `receipts/countersign/commodities-2026-11-28-68f708ed.json` (`check --countersign-file`). GRN sekarang `GoodsReceiptV2` (`sign --doc grn --port-call N --received-at ISO`). Menunggu Anthony soal paket Finlandia.
- Cachet (AJ, miner 804211) = screen sanksi ketiga. Miner 6164 (Praman) sekarang `miner_not_found`.
- API second-opinion publik: escrow payer `0x9cBD…` di-top-up 20 USDC; keeper auto top-up < 2 USDC. Komentar di PR Chrysolite (supplier-detective#1).
- #19/#20 (OpenClaw & Hermes) diklaim + `integrations/`. Publish npm: workflow `publish-mcp.yml` (Trusted Publishing) — **mas Huda** aktifkan trusted publisher di npmjs.com. Demo Hermes butuh API key LLM.
- Platform submission S2 belum diumumkan (Samad, 27 Nov) — pantau #announcements.
- CDP proxy: `scratchpad/pw/cdp-proxy.mjs` (sekali Allow), skrip di `scratchpad/pw/`.

## 11. Update 3 Des (deadline S2 diperpanjang ke 3 Des 23:59 UTC; form submit dibuka di anjoman SETELAH deadline)

- **Chain desks** (#47 / #51 / #54, ditag Ahmed): `scripts/desks.mjs validators|stablecoins|settlements`, aturan di `lib/desks.mjs` (+ `desks.test.mjs`, 23 cek), halaman `desks.html`, receipts `receipts/desks/`. Validators = satu epoch finalized per run (node beacon publik tidak simpan state lama), jalankan ulang untuk menambah snapshot.
- Temuan: ChainSight 6204 jawab 32 ETH untuk validator 206 (314 ETH, konsolidasi); reserve miner beda unit (whole vs micro); pertanyaan supply "all chains" dijawab angka Ethereum; tsup-circle 4126 jawab USDT dengan angka USDC; 5 settlement Sepolia↔Solana complete, 2 incomplete (v6-0 MEGASTAR).
- Discord 3 Des: Anthony dapat paket Finlandia (`receipts/countersign/packet-finlandia-v6-2.json`), tunggu memo signed-nya → verifikasi dengan `check --countersign-file`. AJ dapat hash lengkap Cachet. IMPRINT dibalas. Klaim #47/#51/#54 di #hackathon + update di thread Takar. Duong.D (Naysayer) belum balas.
- Lanjutan 3 Des (malam): memo Anthony `commodities-2026-12-03-afc3ab53` (HOLD, Finlandia v6) terverifikasi; `memoVerdict` sekarang mengikat memo ke deal (`takarDeal` chain/contract/dealId harus cocok, kalau tidak "unusable"). Issue upstream telegraphprotocol/bounties #252–#255 (6204 konsolidasi, 4126 USDT=USDC, katalog provider yang ditagih, unit reserve). Audit with/without (`scripts/desks.mjs audit` → `receipts/desks/with-without.json`): 85 jawaban dinilai (setelah 6 run), 29 salah/tidak terpakai, 0 dipakai Takar.
- CI `.github/workflows/desks.yml`: validators tiap jam, stablecoins+settlements tiap 6 jam, dompet burner sendiri (secret `TAKAR_DESK_KEY`, escrow sudah di-fund). Kalau ask ditolak "payment required escrow" → `AGENT_PRIVATE_KEY=<desk key> node scripts/fund-v2.mjs`. Commit CI bisa konflik di `receipts/*.jsonl`: gabungkan kedua sisi.
- Eval pool VALIDATOR_PERFORMANCE_VERIFY_GENERAL: `evaluator/validator-pairs.mjs` (state beacon dikunci via state_root; node publik tolak slot numerik) → 148 pasangan diupload, 42 admitted, 106 near_duplicate (prompt template). Fokus validator konsolidasi (>32 ETH).
- 3 Des malam (lanjutan 2): #51 sekarang peg dari Chainlink on-chain + cover terhadap supply semua chain (DefiLlama) → USDT HOLD 103,4%. Verdict desk ditulis ke EAS (`scripts/attest.mjs` + `fromDesks`), dan `two()` memakai `/api/reputation` → miner yang salah ditanya terakhir (6121 skor 0). API gratis `/api/validators?ids=`, form di desks.html, MCP `chain_desk` + `ids`. Kurva slippage 1–1000 ETH. Fallback RPC Sepolia = Tenderly (drpc tolak free plan; publicnode memangkas receipt lama → dulu v6-1 "unverified"). Cron GitHub di repo ini best-effort (keeper ±1x/hari), klaim "hourly" sudah dikoreksi. Eval set 2: 42/80 admitted, total 84.
- 3 Des ~18:00 UTC: ERC-8004 agent #11518 (Sepolia, `receipts/erc8004-registration.json`). CI desks.yml sekarang audit + `attest.mjs --send` dari wallet desk (0x99d9…A5f3, ±0,01 ETH Sepolia untuk gas) → reputasi punya 2 attester. Bug regex escape di MCP/form diperbaiki (jangan tulis regex lewat `node -e` dalam single quote). Proposal miss (#47) tidak bisa: node beacon publik tidak melayani proposer duties. Tidak ada Chainlink PoR untuk USDC/PYUSD.
