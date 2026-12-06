import type {
  CandleDataPoint,
  MarketOverviewResponse,
  StockSummary,
} from '../types/models';

export const INITIAL_INDIAN_STOCKS: StockSummary[] = [
  {
    symbol: 'RELIANCE',
    companyName: 'Reliance Industries Ltd.',
    exchange: 'NSE',
    sector: 'Energy & Petrochemicals',
    currentPrice: 2984.50,
    changeAmount: 42.10,
    changePercent: 1.43,
    previousClose: 2942.40,
    dayHigh: 2998.00,
    dayLow: 2935.10,
    yearHigh52w: 3217.90,
    yearLow52w: 2220.30,
    marketCap: 2018500, // In Crores
    peRatio: 28.4,
    pbRatio: 2.65,
    roe: 9.8,
    eps: 105.1,
    updatedAt: new Date().toISOString(),
  },
  {
    symbol: 'TCS',
    companyName: 'Tata Consultancy Services Ltd.',
    exchange: 'NSE',
    sector: 'Information Technology',
    currentPrice: 4125.80,
    changeAmount: -18.50,
    changePercent: -0.45,
    previousClose: 4144.30,
    dayHigh: 4170.00,
    dayLow: 4110.00,
    yearHigh52w: 4585.90,
    yearLow52w: 3313.00,
    marketCap: 1492000,
    peRatio: 32.1,
    pbRatio: 12.8,
    roe: 48.2,
    eps: 128.5,
    updatedAt: new Date().toISOString(),
  },
  {
    symbol: 'INFY',
    companyName: 'Infosys Ltd.',
    exchange: 'NSE',
    sector: 'Information Technology',
    currentPrice: 1845.20,
    changeAmount: 31.40,
    changePercent: 1.73,
    previousClose: 1813.80,
    dayHigh: 1855.00,
    dayLow: 1810.00,
    yearHigh52w: 1991.40,
    yearLow52w: 1355.00,
    marketCap: 765000,
    peRatio: 29.8,
    pbRatio: 9.4,
    roe: 31.5,
    eps: 61.9,
    updatedAt: new Date().toISOString(),
  },
  {
    symbol: 'HDFCBANK',
    companyName: 'HDFC Bank Ltd.',
    exchange: 'NSE',
    sector: 'Financial Services / Banking',
    currentPrice: 1682.40,
    changeAmount: 14.80,
    changePercent: 0.89,
    previousClose: 1667.60,
    dayHigh: 1690.00,
    dayLow: 1660.00,
    yearHigh52w: 1794.00,
    yearLow52w: 1363.55,
    marketCap: 1280000,
    peRatio: 19.2,
    pbRatio: 2.8,
    roe: 16.8,
    eps: 87.6,
    updatedAt: new Date().toISOString(),
  },
  {
    symbol: 'ICICIBANK',
    companyName: 'ICICI Bank Ltd.',
    exchange: 'NSE',
    sector: 'Financial Services / Banking',
    currentPrice: 1245.90,
    changeAmount: 22.30,
    changePercent: 1.82,
    previousClose: 1223.60,
    dayHigh: 1252.00,
    dayLow: 1220.00,
    yearHigh52w: 1362.30,
    yearLow52w: 898.85,
    marketCap: 876000,
    peRatio: 18.5,
    pbRatio: 3.2,
    roe: 18.4,
    eps: 67.3,
    updatedAt: new Date().toISOString(),
  },
  {
    symbol: 'TATAMOTORS',
    companyName: 'Tata Motors Ltd.',
    exchange: 'NSE',
    sector: 'Automobile',
    currentPrice: 978.30,
    changeAmount: -12.40,
    changePercent: -1.25,
    previousClose: 990.70,
    dayHigh: 996.00,
    dayLow: 972.00,
    yearHigh52w: 1179.05,
    yearLow52w: 605.00,
    marketCap: 359000,
    peRatio: 11.4,
    pbRatio: 3.9,
    roe: 35.1,
    eps: 85.8,
    updatedAt: new Date().toISOString(),
  },
  {
    symbol: 'BHARTIARTL',
    companyName: 'Bharti Airtel Ltd.',
    exchange: 'NSE',
    sector: 'Telecommunications',
    currentPrice: 1560.10,
    changeAmount: 28.70,
    changePercent: 1.87,
    previousClose: 1531.40,
    dayHigh: 1572.00,
    dayLow: 1525.00,
    yearHigh52w: 1779.00,
    yearLow52w: 896.00,
    marketCap: 889000,
    peRatio: 64.2,
    pbRatio: 9.1,
    roe: 14.2,
    eps: 24.3,
    updatedAt: new Date().toISOString(),
  },
  {
    symbol: 'LT',
    companyName: 'Larsen & Toubro Ltd.',
    exchange: 'NSE',
    sector: 'Construction & Engineering',
    currentPrice: 3650.00,
    changeAmount: -45.00,
    changePercent: -1.22,
    previousClose: 3695.00,
    dayHigh: 3710.00,
    dayLow: 3635.00,
    yearHigh52w: 3919.90,
    yearLow52w: 2855.00,
    marketCap: 501000,
    peRatio: 37.8,
    pbRatio: 5.4,
    roe: 15.6,
    eps: 96.5,
    updatedAt: new Date().toISOString(),
  },
  {
    symbol: 'ITC',
    companyName: 'ITC Ltd.',
    exchange: 'NSE',
    sector: 'FMCG',
    currentPrice: 472.60,
    changeAmount: 5.20,
    changePercent: 1.11,
    previousClose: 467.40,
    dayHigh: 475.00,
    dayLow: 466.00,
    yearHigh52w: 528.55,
    yearLow52w: 399.30,
    marketCap: 589000,
    peRatio: 28.7,
    pbRatio: 7.9,
    roe: 28.9,
    eps: 16.5,
    updatedAt: new Date().toISOString(),
  },
];

export class StocksService {
  private stockMap = new Map<string, StockSummary>();

  constructor() {
    for (const stock of INITIAL_INDIAN_STOCKS) {
      this.stockMap.set(stock.symbol.toUpperCase(), stock);
    }
  }

  getMarketOverview(): MarketOverviewResponse {
    const all = Array.from(this.stockMap.values());
    const gainers = [...all]
      .sort((a, b) => b.changePercent - a.changePercent)
      .slice(0, 5);
    const losers = [...all]
      .sort((a, b) => a.changePercent - b.changePercent)
      .slice(0, 5);

    return {
      marketStatus: 'OPEN',
      nifty50: {
        name: 'NIFTY 50',
        value: 24541.15,
        changeAmount: 182.40,
        changePercent: 0.75,
      },
      sensex: {
        name: 'SENSEX',
        value: 80504.08,
        changeAmount: 597.67,
        changePercent: 0.75,
      },
      topGainers: gainers,
      topLosers: losers,
      trendingStocks: all.slice(0, 4),
      fetchedAt: new Date().toISOString(),
    };
  }

  searchStocks(query: string): StockSummary[] {
    const q = query.trim().toLowerCase();
    if (!q) return Array.from(this.stockMap.values());

    return Array.from(this.stockMap.values()).filter(
      (s) =>
        s.symbol.toLowerCase().includes(q) ||
        s.companyName.toLowerCase().includes(q) ||
        (s.sector && s.sector.toLowerCase().includes(q)),
    );
  }

  getStockBySymbol(symbol: string): StockSummary | null {
    return this.stockMap.get(symbol.trim().toUpperCase()) ?? null;
  }

  generateCandleHistory(symbol: string, period: string): CandleDataPoint[] {
    const stock = this.getStockBySymbol(symbol);
    const basePrice = stock ? stock.currentPrice : 1000.0;
    const now = Date.now();
    const points: CandleDataPoint[] = [];

    let count = 30;
    let stepMs = 24 * 60 * 60 * 1000;

    switch (period.toUpperCase()) {
      case '1D':
        count = 24;
        stepMs = 15 * 60 * 1000; // 15-min intervals
        break;
      case '1W':
        count = 35;
        stepMs = 4 * 60 * 60 * 1000;
        break;
      case '1M':
        count = 30;
        stepMs = 24 * 60 * 60 * 1000;
        break;
      case '3M':
        count = 45;
        stepMs = 2 * 24 * 60 * 60 * 1000;
        break;
      case '1Y':
        count = 52;
        stepMs = 7 * 24 * 60 * 60 * 1000;
        break;
      case '5Y':
        count = 60;
        stepMs = 30 * 24 * 60 * 60 * 1000;
        break;
    }

    let current = basePrice * (1 - count * 0.003);
    for (let i = count - 1; i >= 0; i--) {
      const time = new Date(now - i * stepMs).toISOString();
      const volatility = current * 0.015;
      const open = current;
      const delta = (Math.sin(i * 0.8) + (Math.random() - 0.45)) * volatility;
      const close = Math.max(10, open + delta);
      const high = Math.max(open, close) + Math.random() * volatility * 0.5;
      const low = Math.max(5, Math.min(open, close) - Math.random() * volatility * 0.5);
      const volume = Math.floor(10000 + Math.random() * 500000);

      points.push({
        timestamp: time,
        open: Math.round(open * 100) / 100,
        high: Math.round(high * 100) / 100,
        low: Math.round(low * 100) / 100,
        close: Math.round(close * 100) / 100,
        volume,
      });

      current = close;
    }

    return points;
  }
}

export const stocksService = new StocksService();
