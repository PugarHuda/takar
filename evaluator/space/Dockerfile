# Runnable executor for a Takar evaluator adapter, as a Hugging Face Docker Space (free CPU tier).
# Validators POST /runnable {"batch":[{"tokens":[...]}]} and compare our scores with their own run.
#
# Build args: PACKAGE_URL = the immutable .safetensors (raw.githubusercontent.com pinned to a commit),
#             PACKAGE_SHA256 = its sha256 (checked at build).
FROM golang:1.25-bookworm AS build
RUN git clone --depth 1 https://github.com/telegraphprotocol/telegraph-wasm-baseline.git /kit
WORKDIR /kit
RUN CGO_ENABLED=1 go build -o /out/adapterexec ./cmd/adapterexec

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
ARG PACKAGE_URL
ARG PACKAGE_SHA256
ENV BASE=https://github.com/telegraphprotocol/telegraph-foundation/releases/download/minicheck-deberta-v3-large-512-with-ref-v1-with-training-base
WORKDIR /app
RUN mkdir foundation && cd foundation && \
    for f in foundation.json foundation.onnx foundation.onnx.data head.safetensors foundation_engine.wasm tokenizer.json SHA256SUMS; do curl -fL --retry 3 -O "$BASE/$f"; done && \
    sha256sum -c SHA256SUMS --ignore-missing
RUN curl -fL --retry 3 -o adapter.safetensors "$PACKAGE_URL" && echo "$PACKAGE_SHA256  adapter.safetensors" | sha256sum -c -
COPY --from=build /out/adapterexec /app/adapterexec
ENV FOUNDATION_MODEL_PATH=/app/foundation/foundation.json \
    FOUNDATION_MODEL_HASH=ec915083f2861de46875bfafee1a9c93070d81d71a91cb22689a4adb4705b726 \
    FOUNDATION_MODEL_VERSION=minicheck-deberta-v3-large \
    FOUNDATION_ENGINE_WASM_PATH=/app/foundation/foundation_engine.wasm \
    FOUNDATION_ENGINE_WASM_HASH=7927d9c857e575ac21b3f2a7b6d5b2fa0d1af8f2c8dd68ef75078ff56ef9a5e8
EXPOSE 7860
CMD ["/app/adapterexec", "--package", "/app/adapter.safetensors", "--listen", "0.0.0.0:7860"]
