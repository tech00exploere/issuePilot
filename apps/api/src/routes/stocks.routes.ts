import { Router } from 'express';
import { BadRequestError, NotFoundError, asyncHandler } from '../common/errors';
import { requireAuth } from '../middleware/auth.middleware';
import { stocksService } from '../services/stocks.service';

export const stocksRouter = Router();

stocksRouter.use(requireAuth);

stocksRouter.get(
  '/market/overview',
  asyncHandler(async (_req, res) => {
    const overview = stocksService.getMarketOverview();
    res.json(overview);
  }),
);

stocksRouter.get(
  '/stocks/search',
  asyncHandler(async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const stocks = stocksService.searchStocks(query);
    res.json({ stocks });
  }),
);

stocksRouter.get(
  '/stocks/:symbol',
  asyncHandler(async (req, res) => {
    const symbol = req.params.symbol;
    const stock = stocksService.getStockBySymbol(symbol);
    if (!stock) throw new NotFoundError(`Stock '${symbol}' not found.`);
    res.json({ stock });
  }),
);

stocksRouter.get(
  '/stocks/:symbol/history',
  asyncHandler(async (req, res) => {
    const symbol = req.params.symbol;
    const period = typeof req.query.period === 'string' ? req.query.period : '1M';
    const history = stocksService.generateCandleHistory(symbol, period);
    res.json({ symbol: symbol.toUpperCase(), period, history });
  }),
);
