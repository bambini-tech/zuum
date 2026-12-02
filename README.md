# ZUUM by DigitalDon

**Zoom into any candle and see who moved it.** Find a Solana token, press Scan,
anchor a candle on its chart and scroll in: the candle opens in glass, with
every wallet that traded it stacked inside.

A new DigitalDon product, built for **Long Tail**, the Solana hackathon by
CoinGecko API and Superteam (1 to 15 December 2026), in the Analytics, Data &
Media track. Live at [zuum.digitaldon.net](https://zuum.digitaldon.net) once
deployed.

> In development. The sections below fill in as the build lands.

## Setup

```bash
git clone https://github.com/bambini-tech/zuum.git
cd zuum
cp env.example .env              # add your COINGECKO_API_KEY
git config core.hooksPath .githooks   # secret scan before every commit
```

## How CoinGecko API is used

To come with the first build.

## How Solana is used

To come with the first build.

## Security

The CoinGecko key stays on the server: the browser only talks to ZUUM's own
server, which adds the key on an allowlist of routes. Report a vulnerability
privately, as described in [SECURITY.md](SECURITY.md).

---

A DigitalDon product · [digitaldon.net](https://digitaldon.net) · Data from
[CoinGecko](https://www.coingecko.com/en/api)
