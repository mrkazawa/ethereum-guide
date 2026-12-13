# Ethereum, Byte by Byte

How Ethereum works, from the world computer down to the bytes. 45 short lessons in 9 chapters, each with something to click, change and break: step through EVM bytecode with real gas costs, watch Keccak absorb a message, sign a transaction and recover its sender, decode real mainnet transactions, move the base fee, build a Merkle Patricia trie, finalize a checkpoint, fill a blob. A lesson counts as complete only when its quiz is passed.

Sister site of [Bitcoin, Byte by Byte](https://github.com/mrkazawa/bitcoin-guide): same layout, same rules.

- **Website:** https://mrkazawa.github.io/ethereum-guide/
- **Docker image** (works offline once pulled):

  ```bash
  docker run -d -p 8081:80 --name ethereum yoktian/ethereum-guide
  ```

  Then open http://localhost:8081.

## How it's built

- Plain HTML, CSS and JavaScript modules in `site/`. No build step, no dependencies, no trackers. The home dashboard and the block explorer read live data from a public JSON-RPC node (PublicNode) and the public Blockscout API; everything else works offline.
- Ethereum is written from scratch in `site/js/lib/` so students can read it: Keccak-256, RLP, secp256k1 with public key recovery, addresses and EIP-55, all five transaction types, the contract ABI, an EVM with real gas costs, Merkle Patricia tries with proofs, the EIP-1559 and blob fee rules, BIP 32/39.
- `tests/` checks the library against known vectors and real chain data (the genesis block, the first transaction of 2015, a 2026 mainnet block whose hash, transaction hashes, senders and transactions root are all recomputed), validates every quiz pool, and enforces size budgets and style rules. The Docker build and CI run them. The EVM's gas numbers were cross-checked against `@ethereumjs/evm` (`tools/evm-diff.mjs`, dev only).

Rules for contributors (writing, design, performance): [CLAUDE.md](CLAUDE.md). Markup and quiz reference: [AUTHORING.md](AUTHORING.md).

## Run locally (Docker only, no Node needed)

```bash
docker run --rm -p 8891:80 -v "$PWD/site":/usr/share/nginx/html:ro nginx:1.31.10-alpine
docker run --rm -v "$PWD":/w -w /w node:24-alpine sh -c 'for t in tests/*.test.mjs; do node $t || exit 1; done'
```

## Publishing

Every push to `main` runs the tests, deploys `site/` to the `gh-pages` branch (GitHub Pages), and, if the repository variable `DOCKERHUB_USERNAME` and secret `DOCKERHUB_TOKEN` are set, pushes the image. Manual image build:

```bash
docker build -t yoktian/ethereum-guide:latest . && docker push yoktian/ethereum-guide:latest
```

## Safety

The crypto code is for teaching: readable, not constant-time. Never use it for real funds, and never type a real private key or seed phrase into any website.
