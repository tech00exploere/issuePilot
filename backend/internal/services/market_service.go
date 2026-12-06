package services

import (
	"math"
	"math/rand"
	"sort"
	"strings"
	"time"

	"stockpilot-backend/internal/models"
)

var InitialIndianStocks = []models.StockSummary{
	{
		Symbol:        "RELIANCE",
		CompanyName:   "Reliance Industries Ltd.",
		Exchange:      "NSE",
		Sector:        "Energy & Petrochemicals",
		CurrentPrice:  2984.50,
		ChangeAmount:  42.10,
		ChangePercent: 1.43,
		PreviousClose: 2942.40,
		DayHigh:       2998.00,
		DayLow:        2935.10,
		YearHigh52w:   3217.90,
		YearLow52w:    2220.30,
		MarketCap:     2018500,
		PERatio:       28.4,
		PBRatio:       2.65,
		ROE:           9.8,
		EPS:           105.1,
		UpdatedAt:     time.Now(),
	},
	{
		Symbol:        "TCS",
		CompanyName:   "Tata Consultancy Services Ltd.",
		Exchange:      "NSE",
		Sector:        "Information Technology",
		CurrentPrice:  4125.80,
		ChangeAmount:  -18.50,
		ChangePercent: -0.45,
		PreviousClose: 4144.30,
		DayHigh:       4170.00,
		DayLow:        4110.00,
		YearHigh52w:   4585.90,
		YearLow52w:    3313.00,
		MarketCap:     1492000,
		PERatio:       32.1,
		PBRatio:       12.8,
		ROE:           48.2,
		EPS:           128.5,
		UpdatedAt:     time.Now(),
	},
	{
		Symbol:        "INFY",
		CompanyName:   "Infosys Ltd.",
		Exchange:      "NSE",
		Sector:        "Information Technology",
		CurrentPrice:  1845.20,
		ChangeAmount:  31.40,
		ChangePercent: 1.73,
		PreviousClose: 1813.80,
		DayHigh:       1855.00,
		DayLow:        1810.00,
		YearHigh52w:   1991.40,
		YearLow52w:    1355.00,
		MarketCap:     765000,
		PERatio:       29.8,
		PBRatio:       9.4,
		ROE:           31.5,
		EPS:           61.9,
		UpdatedAt:     time.Now(),
	},
	{
		Symbol:        "HDFCBANK",
		CompanyName:   "HDFC Bank Ltd.",
		Exchange:      "NSE",
		Sector:        "Financial Services / Banking",
		CurrentPrice:  1682.40,
		ChangeAmount:  14.80,
		ChangePercent: 0.89,
		PreviousClose: 1667.60,
		DayHigh:       1690.00,
		DayLow:        1660.00,
		YearHigh52w:   1794.00,
		YearLow52w:    1363.55,
		MarketCap:     1280000,
		PERatio:       19.2,
		PBRatio:       2.8,
		ROE:           16.8,
		EPS:           87.6,
		UpdatedAt:     time.Now(),
	},
	{
		Symbol:        "ICICIBANK",
		CompanyName:   "ICICI Bank Ltd.",
		Exchange:      "NSE",
		Sector:        "Financial Services / Banking",
		CurrentPrice:  1245.90,
		ChangeAmount:  22.30,
		ChangePercent: 1.82,
		PreviousClose: 1223.60,
		DayHigh:       1252.00,
		DayLow:        1220.00,
		YearHigh52w:   1362.30,
		YearLow52w:    898.85,
		MarketCap:     876000,
		PERatio:       18.5,
		PBRatio:       3.2,
		ROE:           18.4,
		EPS:           67.3,
		UpdatedAt:     time.Now(),
	},
	{
		Symbol:        "TATAMOTORS",
		CompanyName:   "Tata Motors Ltd.",
		Exchange:      "NSE",
		Sector:        "Automobile",
		CurrentPrice:  978.30,
		ChangeAmount:  -12.40,
		ChangePercent: -1.25,
		PreviousClose: 990.70,
		DayHigh:       996.00,
		DayLow:        972.00,
		YearHigh52w:   1179.05,
		YearLow52w:    605.00,
		MarketCap:     359000,
		PERatio:       11.4,
		PBRatio:       3.9,
		ROE:           35.1,
		EPS:           85.8,
		UpdatedAt:     time.Now(),
	},
	{
		Symbol:        "BHARTIARTL",
		CompanyName:   "Bharti Airtel Ltd.",
		Exchange:      "NSE",
		Sector:        "Telecommunications",
		CurrentPrice:  1560.10,
		ChangeAmount:  28.70,
		ChangePercent: 1.87,
		PreviousClose: 1531.40,
		DayHigh:       1572.00,
		DayLow:        1525.00,
		YearHigh52w:   1779.00,
		YearLow52w:    896.00,
		MarketCap:     889000,
		PERatio:       64.2,
		PBRatio:       9.1,
		ROE:           14.2,
		EPS:           24.3,
		UpdatedAt:     time.Now(),
	},
	{
		Symbol:        "LT",
		CompanyName:   "Larsen & Toubro Ltd.",
		Exchange:      "NSE",
		Sector:        "Construction & Engineering",
		CurrentPrice:  3650.00,
		ChangeAmount:  -45.00,
		ChangePercent: -1.22,
		PreviousClose: 3695.00,
		DayHigh:       3710.00,
		DayLow:        3635.00,
		YearHigh52w:   3919.90,
		YearLow52w:    2855.00,
		MarketCap:     501000,
		PERatio:       37.8,
		PBRatio:       5.4,
		ROE:           15.6,
		EPS:           96.5,
		UpdatedAt:     time.Now(),
	},
	{
		Symbol:        "ITC",
		CompanyName:   "ITC Ltd.",
		Exchange:      "NSE",
		Sector:        "FMCG",
		CurrentPrice:  472.60,
		ChangeAmount:  5.20,
		ChangePercent: 1.11,
		PreviousClose: 467.40,
		DayHigh:       475.00,
		DayLow:        466.00,
		YearHigh52w:   528.55,
		YearLow52w:    399.30,
		MarketCap:     589000,
		PERatio:       28.7,
		PBRatio:       7.9,
		ROE:           28.9,
		EPS:           16.5,
		UpdatedAt:     time.Now(),
	},
}

type MarketService struct {
	stocksMap map[string]models.StockSummary
}

func NewMarketService() *MarketService {
	m := make(map[string]models.StockSummary)
	for _, stock := range InitialIndianStocks {
		m[stock.Symbol] = stock
	}
	return &MarketService{stocksMap: m}
}

func (s *MarketService) GetMarketOverview() models.MarketOverviewResponse {
	all := make([]models.StockSummary, 0, len(s.stocksMap))
	for _, stock := range s.stocksMap {
		all = append(all, stock)
	}

	gainers := make([]models.StockSummary, len(all))
	copy(gainers, all)
	sort.Slice(gainers, func(i, j int) bool {
		return gainers[i].ChangePercent > gainers[j].ChangePercent
	})
	if len(gainers) > 5 {
		gainers = gainers[:5]
	}

	losers := make([]models.StockSummary, len(all))
	copy(losers, all)
	sort.Slice(losers, func(i, j int) bool {
		return losers[i].ChangePercent < losers[j].ChangePercent
	})
	if len(losers) > 5 {
		losers = losers[:5]
	}

	trending := all
	if len(trending) > 4 {
		trending = trending[:4]
	}

	return models.MarketOverviewResponse{
		MarketStatus: "OPEN",
		Nifty50: models.MarketIndexInfo{
			Name:          "NIFTY 50",
			Value:         24541.15,
			ChangeAmount:  182.40,
			ChangePercent: 0.75,
		},
		Sensex: models.MarketIndexInfo{
			Name:          "SENSEX",
			Value:         80504.08,
			ChangeAmount:  597.67,
			ChangePercent: 0.75,
		},
		TopGainers:     gainers,
		TopLosers:      losers,
		TrendingStocks: trending,
		FetchedAt:      time.Now(),
	}
}

func (s *MarketService) SearchStocks(query string) []models.StockSummary {
	q := strings.TrimSpace(strings.ToLower(query))
	all := make([]models.StockSummary, 0, len(s.stocksMap))
	for _, stock := range s.stocksMap {
		if q == "" ||
			strings.Contains(strings.ToLower(stock.Symbol), q) ||
			strings.Contains(strings.ToLower(stock.CompanyName), q) ||
			strings.Contains(strings.ToLower(stock.Sector), q) {
			all = append(all, stock)
		}
	}
	return all
}

func (s *MarketService) GetStockBySymbol(symbol string) (models.StockSummary, bool) {
	stock, exists := s.stocksMap[strings.ToUpper(strings.TrimSpace(symbol))]
	return stock, exists
}

func (s *MarketService) GenerateCandleHistory(symbol string, period string) []models.CandleDataPoint {
	stock, exists := s.GetStockBySymbol(symbol)
	basePrice := 1000.0
	if exists {
		basePrice = stock.CurrentPrice
	}

	now := time.Now()
	count := 30
	step := 24 * time.Hour

	switch strings.ToUpper(period) {
	case "1D":
		count = 24
		step = 15 * time.Minute
	case "1W":
		count = 35
		step = 4 * time.Hour
	case "1M":
		count = 30
		step = 24 * time.Hour
	case "3M":
		count = 45
		step = 48 * time.Hour
	case "1Y":
		count = 52
		step = 7 * 24 * time.Hour
	case "5Y":
		count = 60
		step = 30 * 24 * time.Hour
	}

	points := make([]models.CandleDataPoint, 0, count)
	current := basePrice * (1.0 - float64(count)*0.003)

	for i := count - 1; i >= 0; i-- {
		timestamp := now.Add(-time.Duration(i) * step)
		volatility := current * 0.015
		open := current
		delta := (math.Sin(float64(i)*0.8) + (rand.Float64() - 0.45)) * volatility
		closeVal := math.Max(10.0, open+delta)
		high := math.Max(open, closeVal) + rand.Float64()*volatility*0.5
		low := math.Max(5.0, math.Min(open, closeVal)-rand.Float64()*volatility*0.5)
		volume := int64(10000 + rand.Intn(500000))

		points = append(points, models.CandleDataPoint{
			Timestamp: timestamp,
			Open:      math.Round(open*100) / 100,
			High:      math.Round(high*100) / 100,
			Low:       math.Round(low*100) / 100,
			Close:     math.Round(closeVal*100) / 100,
			Volume:    volume,
		})

		current = closeVal
	}

	return points
}
