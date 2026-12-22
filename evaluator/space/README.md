---
title: Takar ONCHAIN_TX_LOOKUP evaluator
emoji: 🔎
colorFrom: gray
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
license: mit
---

Runnable executor for Takar's Telegraph evaluator adapter (`ONCHAIN_TX_LOOKUP`, lora-v2 on the
MiniCheck-DeBERTa-v3-Large 512 foundation). `POST /runnable` with `{"batch":[{"tokens":[1,100,200,2]}]}`.

Space variables (passed to the Docker build): `PACKAGE_URL` (the pinned .safetensors) and `PACKAGE_SHA256`.
Source: https://github.com/PugarHuda/takar/tree/main/evaluator
