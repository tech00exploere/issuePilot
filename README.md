# BullBear — Stock Market Research, Portfolio Tracking & Paper Trading App

BullBear is a modern stock market research and paper trading mobile application built with **Flutter** (mobile client) and **Go / Gin** (backend API with PostgreSQL).

## Architecture

- **`apps/mobile`** — Flutter mobile app (Android & iOS)
  - Market Overview (Nifty 50, Sensex, Top Gainers, Top Losers, Trending Stocks)
  - Stock Search, Detailed Quotes, Interactive Price Charts & Candle History
  - Paper Trading Portfolio (Virtual Balance, Holdings, Order Execution & P&L tracking)
  - Custom Watchlists and Price Alerts
  - Trading Journal for investment notes & rationales
- **`backend/`** — Go + Gin backend API (`:4000/api`)
  - JWT Bearer Token Authentication
  - RESTful endpoints for market data, paper trading portfolio, watchlists, alerts, and journal

## Quickstart

### 1. Start Backend API

```powershell
cd backend
go run cmd/server/main.go
```

The Go API runs at `http://localhost:4000/api` (health check: `GET /api/health`).

### 2. Run the Flutter Mobile App

```powershell
cd apps/mobile
flutter pub get
flutter run
```

- **Android Emulator**: connects automatically to `http://10.0.2.2:4000/api`
- **iOS Simulator**: connects automatically to `http://localhost:4000/api`
