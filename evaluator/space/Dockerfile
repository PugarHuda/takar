# Runnable executor for a Takar evaluator adapter, as a Hugging Face Docker Space (free CPU tier).
# Validators POST /runnable {"batch":[{"tokens":[...]}]} and compare our scores with their own run.
#
# Build args: PACKAGE_URL = the immutable .safetensors (raw.githubusercontent.com pinned to a commit),
#             PACKAGE_SHA256 = its sha256 (checked at build).
FROM golang:1.25-bookworm AS build
# Kit pinned to a commit (bump deliberately; ADAPTER-HANDOFF.md trains with the same kit).
ARG KIT_COMMIT=702b82c89e62d7811e9764179a8ab7d2333a083a
RUN git init -q /kit && cd /kit && git fetch -q --depth 1 https://github.com/telegraphprotocol/telegraph-wasm-baseline.git $KIT_COMMIT && git checkout -q --detach FETCH_HEAD
WORKDIR /kit
RUN CGO_ENABLED=1 go build -o /out/adapterexec ./cmd/adapterexec

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
ARG PACKAGE_URL
ARG PACKAGE_SHA256
ENV BASE=https://github.com/telegraphprotocol/telegraph-foundation/releases/download/minicheck-deberta-v3-large-512-with-ref-v1-with-training-base
WORKDIR /app
# Expected hashes come from anjoman.ai/docs/scoring/current-models (foundation.json's hash is the foundation
# identity), not from the download origin; every file must match or the build fails.
RUN mkdir foundation && cd foundation && \
    printf '%s\n' \
      "ec915083f2861de46875bfafee1a9c93070d81d71a91cb22689a4adb4705b726  foundation.json" \
      "d59b85650bd3a31f4b29e6c23693336bd5a30674dc6431ea86905b9274b4f46f  foundation.onnx" \
      "fe6cc0ab8bd5edf2c83537f8578131bddb83376af55c04e84c50ca82c6ad761f  foundation.onnx.data" \
      "23ce7d5588acea643b4bb7f2f2aae0dd5821b1f219ceb4807793d931728c9aff  head.safetensors" \
      "7927d9c857e575ac21b3f2a7b6d5b2fa0d1af8f2c8dd68ef75078ff56ef9a5e8  foundation_engine.wasm" \
      "8bfb874b90f3b3ea9481289bf351eef77462f0935f526ea107f53789708cc5d4  tokenizer.json" > EXPECTED && \
    for f in $(awk '{print $2}' EXPECTED); do curl -fL --retry 3 -O "$BASE/$f"; done && \
    sha256sum -c --strict EXPECTED
RUN test -n "$PACKAGE_SHA256" && curl -fL --retry 3 -o adapter.safetensors "$PACKAGE_URL" && echo "$PACKAGE_SHA256  adapter.safetensors" | sha256sum -c -
COPY --from=build /out/adapterexec /app/adapterexec
ENV FOUNDATION_MODEL_PATH=/app/foundation/foundation.json \
    FOUNDATION_MODEL_HASH=ec915083f2861de46875bfafee1a9c93070d81d71a91cb22689a4adb4705b726 \
    FOUNDATION_MODEL_VERSION=minicheck-deberta-v3-large \
    FOUNDATION_ENGINE_WASM_PATH=/app/foundation/foundation_engine.wasm \
    FOUNDATION_ENGINE_WASM_HASH=7927d9c857e575ac21b3f2a7b6d5b2fa0d1af8f2c8dd68ef75078ff56ef9a5e8
EXPOSE 7860
CMD ["/app/adapterexec", "--package", "/app/adapter.safetensors", "--listen", "0.0.0.0:7860"]
