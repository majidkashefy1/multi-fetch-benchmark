FROM rust:1.83 as builder
WORKDIR /app
COPY . .
RUN apt-get update && apt-get install -y pkg-config libssl-dev ca-certificates
RUN cargo build --release


FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=builder /app/target/release/rust_fetch /usr/local/bin/rust_fetch
EXPOSE 8085
CMD ["/usr/local/bin/rust_fetch"]
