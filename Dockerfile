# Ethereum, Byte by Byte: interactive Ethereum lessons as a Docker image,
# like docker/getting-started.
#   docker run -d -p 8081:80 --name ethereum yoktian/ethereum-guide
#   then open http://localhost:8081

# ---- Stage 1: test the crypto library (build fails if a test fails) ----
FROM node:24-alpine AS test
WORKDIR /w
COPY site ./site
COPY tests ./tests
RUN for t in tests/*.test.mjs; do node "$t" || exit 1; done

# ---- Stage 2: static files served by nginx ----
FROM nginx:1.31.10-alpine
LABEL org.opencontainers.image.title="ethereum-guide" \
      org.opencontainers.image.description="Ethereum, Byte by Byte - interactive Ethereum lessons"
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=test /w/site /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
