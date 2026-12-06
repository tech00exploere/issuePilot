package models

import "time"

type User struct {
	ID           string    `json:"id"`
	Email        string    `json:"email"`
	PasswordHash string    `json:"-"`
	DisplayName  string    `json:"displayName"`
	AvatarUrl    string    `json:"avatarUrl,omitempty"`
	CreatedAt    time.Time `json:"createdAt"`
}

type AuthResponse struct {
	User  User   `json:"user"`
	Token string `json:"token"`
}

type LoginRequest struct {
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
}

type RegisterRequest struct {
	Email       string `json:"email" binding:"required,email"`
	Password    string `json:"password" binding:"required,min=6"`
	DisplayName string `json:"displayName" binding:"required"`
}

type StockSummary struct {
	Symbol        string    `json:"symbol"`
	CompanyName   string    `json:"companyName"`
	Exchange      string    `json:"exchange"`
	Sector        string    `json:"sector"`
	CurrentPrice  float64   `json:"currentPrice"`
	ChangeAmount  float64   `json:"changeAmount"`
	ChangePercent float64   `json:"changePercent"`
	PreviousClose float64   `json:"previousClose"`
	DayHigh       float64   `json:"dayHigh"`
	DayLow        float64   `json:"dayLow"`
	YearHigh52w   float64   `json:"yearHigh52w"`
	YearLow52w    float64   `json:"yearLow52w"`
	MarketCap     float64   `json:"marketCap"`
	PERatio       float64   `json:"peRatio"`
	PBRatio       float64   `json:"pbRatio"`
	ROE           float64   `json:"roe"`
	EPS           float64   `json:"eps"`
	UpdatedAt     time.Time `json:"updatedAt"`
}

type CandleDataPoint struct {
	Timestamp time.Time `json:"timestamp"`
	Open      float64   `json:"open"`
	High      float64   `json:"high"`
	Low       float64   `json:"low"`
	Close     float64   `json:"close"`
	Volume    int64     `json:"volume"`
}

type MarketIndexInfo struct {
	Name          string  `json:"name"`
	Value         float64 `json:"value"`
	ChangeAmount  float64 `json:"changeAmount"`
	ChangePercent float64 `json:"changePercent"`
}

type MarketOverviewResponse struct {
	MarketStatus   string          `json:"marketStatus"`
	Nifty50        MarketIndexInfo `json:"nifty50"`
	Sensex         MarketIndexInfo `json:"sensex"`
	TopGainers     []StockSummary  `json:"topGainers"`
	TopLosers      []StockSummary  `json:"topLosers"`
	TrendingStocks []StockSummary  `json:"trendingStocks"`
	FetchedAt      time.Time       `json:"fetchedAt"`
}

type PortfolioSummary struct {
	ID                    string    `json:"id"`
	UserID                string    `json:"userId"`
	VirtualBalance        float64   `json:"virtualBalance"`
	TotalInvested         float64   `json:"totalInvested"`
	CurrentPortfolioValue float64   `json:"currentPortfolioValue"`
	TotalPnl              float64   `json:"totalPnl"`
	TotalPnlPercent       float64   `json:"totalPnlPercent"`
	RealizedPnl           float64   `json:"realizedPnl"`
	UnrealizedPnl         float64   `json:"unrealizedPnl"`
	UpdatedAt             time.Time `json:"updatedAt"`
}

type HoldingSummary struct {
	ID                   string  `json:"id"`
	StockSymbol          string  `json:"stockSymbol"`
	CompanyName          string  `json:"companyName"`
	Quantity             int     `json:"quantity"`
	AverageBuyPrice      float64 `json:"averageBuyPrice"`
	CurrentPrice         float64 `json:"currentPrice"`
	InvestedAmount       float64 `json:"investedAmount"`
	CurrentValue         float64 `json:"currentValue"`
	UnrealizedPnl        float64 `json:"unrealizedPnl"`
	UnrealizedPnlPercent float64 `json:"unrealizedPnlPercent"`
}

type PaperOrder struct {
	ID             string    `json:"id"`
	StockSymbol    string    `json:"stockSymbol"`
	OrderType      string    `json:"orderType"` // BUY or SELL
	Quantity       int       `json:"quantity"`
	ExecutionPrice float64   `json:"executionPrice"`
	TotalAmount    float64   `json:"totalAmount"`
	Status         string    `json:"status"` // EXECUTED / CANCELLED
	ExecutedAt     time.Time `json:"executedAt"`
}

type OrderRequest struct {
	Symbol    string `json:"symbol" binding:"required"`
	OrderType string `json:"orderType" binding:"required"` // BUY / SELL
	Quantity  int    `json:"quantity" binding:"required,gt=0"`
}

type WatchlistSummary struct {
	ID       string         `json:"id"`
	Name     string         `json:"name"`
	Position int            `json:"position"`
	Items    []StockSummary `json:"items"`
}

type CreateWatchlistRequest struct {
	Name string `json:"name" binding:"required"`
}

type AddStockRequest struct {
	Symbol string `json:"symbol" binding:"required"`
}

type PriceAlert struct {
	ID          string     `json:"id"`
	StockSymbol string     `json:"stockSymbol"`
	AlertType   string     `json:"alertType"` // ABOVE / BELOW / PERCENT_CHANGE
	TargetValue float64    `json:"targetValue"`
	IsActive    bool       `json:"isActive"`
	TriggeredAt *time.Time `json:"triggeredAt"`
	CreatedAt   time.Time  `json:"createdAt"`
}

type CreateAlertRequest struct {
	Symbol      string  `json:"symbol" binding:"required"`
	AlertType   string  `json:"alertType" binding:"required"`
	TargetValue float64 `json:"targetValue" binding:"required,gt=0"`
}

type JournalEntry struct {
	ID             string    `json:"id"`
	StockSymbol    *string   `json:"stockSymbol"`
	Title          string    `json:"title"`
	Content        string    `json:"content"`
	TradeRationale *string   `json:"tradeRationale"`
	PriceTarget    *float64  `json:"priceTarget"`
	CreatedAt      time.Time `json:"createdAt"`
	UpdatedAt      time.Time `json:"updatedAt"`
}

type CreateJournalRequest struct {
	StockSymbol    string   `json:"stockSymbol"`
	Title          string   `json:"title" binding:"required"`
	Content        string   `json:"content" binding:"required"`
	TradeRationale string   `json:"tradeRationale"`
	PriceTarget    *float64 `json:"priceTarget"`
}
