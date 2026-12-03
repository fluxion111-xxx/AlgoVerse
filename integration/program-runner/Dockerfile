FROM debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e
RUN apt-get update && apt-get install -y --no-install-recommends clang-14 gdb python3 libc6-dev libstdc++-12-dev \
    && rm -rf /var/lib/apt/lists/*
COPY runner.py debug-python.py debug-native.py /opt/lab/
USER 65532:65532
WORKDIR /tmp
ENV HOME=/tmp LANG=C.UTF-8 PYTHONDONTWRITEBYTECODE=1
ENTRYPOINT ["/usr/bin/timeout", "--kill-after=1s", "9s", "/usr/bin/python3", "-I", "/opt/lab/runner.py"]
