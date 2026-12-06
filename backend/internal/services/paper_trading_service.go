package services

import (
	"errors"
	"fmt"
	"math"
	"sync"
	"time"

	"github.com/google/uuid"
	"stockpilot-backend/internal/models"
)

const InitialVirtualBalance = 100000.0

type PaperTradingService struct {
	mu            sync.Mutex
	marketService *MarketService
	portfolios    map[string]*models.PortfolioSummary
	holdings      map[string]map[string]*models.HoldingSummary // userID -> symbol -> holding
	orders        map[string][]models.PaperOrder              // userID -> orders
}

func NewPaperTradingService(marketService *MarketService) *PaperTradingService {
	return &PaperTradingService{
		marketService: marketService,
		portfolios:    make(map[string]*models.PortfolioSummary),
		holdings:      make(map[string]map[string]*models.HoldingSummary),
		orders:        make(map[string][]models.PaperOrder),
	}
}

func (s *PaperTradingService) GetOrCreatePortfolio(userID string) models.PortfolioSummary {
	s.mu.Lock()
	defer s.mu.Unlock()

	p, exists := s.portfolios[userID]
	if !exists {
		p = &models.PortfolioSummary{
			ID:             uuid.New().String(),
			UserID:         userID,
			VirtualBalance: InitialVirtualBalance,
			TotalInvested:  0.0,
			RealizedPnl:    0.0,
			UpdatedAt:      time.Now(),
		}
		s.portfolios[userID] = p
		s.holdings[userID] = make(map[string]*models.HoldingSummary)
		s.orders[userID] = make([]models.PaperOrder, 0)
	}

	userHoldings := s.holdings[userID]
	var totalInvested float64
	var currentHoldingsValue float64
	var unrealizedPnl float64

	for sym, h := range userHoldings {
		stock, stockExists := s.marketService.GetStockBySymbol(sym)
		currentPrice := h.AverageBuyPrice
		if stockExists {
			currentPrice = stock.CurrentPrice
		}

		invested := h.AverageBuyPrice * float64(h.Quantity)
		currentVal := currentPrice * float64(h.Quantity)
		hUnrealizedPnl := currentVal - invested

		h.CurrentPrice = math.Round(currentPrice*100) / 100
		h.InvestedAmount = math.Round(invested*100) / 100
		h.CurrentValue = math.Round(currentVal*100) / 100
		h.UnrealizedPnl = math.Round(hUnrealizedPnl*100) / 100
		if invested > 0 {
			h.UnrealizedPnlPercent = math.Round((hUnrealizedPnl/invested)*100*100) / 100
		} else {
			h.UnrealizedPnlPercent = 0.0
		}

		totalInvested += invested
		currentHoldingsValue += currentVal
		unrealizedPnl += hUnrealizedPnl
	}

	p.TotalInvested = math.Round(totalInvested*100) / 100
	p.CurrentPortfolioValue = math.Round((p.VirtualBalance+currentHoldingsValue)*100) / 100
	totalPnl := p.RealizedPnl + unrealizedPnl
	p.TotalPnl = math.Round(totalPnl*100) / 100
	p.TotalPnlPercent = math.Round((totalPnl/InitialVirtualBalance)*100*100) / 100
	p.UnrealizedPnl = math.Round(unrealizedPnl*100) / 100
	p.UpdatedAt = time.Now()

	return *p
}

func (s *PaperTradingService) GetHoldings(userID string) []models.HoldingSummary {
	s.GetOrCreatePortfolio(userID)

	s.mu.Lock()
	defer s.mu.Unlock()

	userHoldings := s.holdings[userID]
	result := make([]models.HoldingSummary, 0, len(userHoldings))
	for _, h := range userHoldings {
		result = append(result, *h)
	}

	return result
}

func (s *PaperTradingService) ExecuteOrder(userID string, req models.OrderRequest) (models.PaperOrder, models.PortfolioSummary, error) {
	if req.Quantity <= 0 {
		return models.PaperOrder{}, models.PortfolioSummary{}, errors.New("quantity must be greater than zero")
	}

	stock, exists := s.marketService.GetStockBySymbol(req.Symbol)
	if !exists {
		return models.PaperOrder{}, models.PortfolioSummary{}, fmt.Errorf("stock symbol '%s' not found", req.Symbol)
	}

	s.GetOrCreatePortfolio(userID)

	s.mu.Lock()
	defer s.mu.Unlock()

	p := s.portfolios[userID]
	userHoldings := s.holdings[userID]

	executionPrice := stock.CurrentPrice
	totalAmount := executionPrice * float64(req.Quantity)
	now := time.Now()

	if req.OrderType == "BUY" {
		if p.VirtualBalance < totalAmount {
			return models.PaperOrder{}, models.PortfolioSummary{}, fmt.Errorf(
				"insufficient virtual balance (Required: ₹%.2f, Available: ₹%.2f)", totalAmount, p.VirtualBalance,
			)
		}

		p.VirtualBalance -= totalAmount

		existing, hExists := userHoldings[stock.Symbol]
		if hExists {
			oldQty := float64(existing.Quantity)
			oldAvg := existing.AverageBuyPrice
			newQty := float64(existing.Quantity + req.Quantity)
			newAvg := (oldQty*oldAvg + totalAmount) / newQty

			existing.Quantity += req.Quantity
			existing.AverageBuyPrice = math.Round(newAvg*100) / 100
		} else {
			userHoldings[stock.Symbol] = &models.HoldingSummary{
				ID:              uuid.New().String(),
				StockSymbol:     stock.Symbol,
				CompanyName:     stock.CompanyName,
				Quantity:        req.Quantity,
				AverageBuyPrice: math.Round(executionPrice*100) / 100,
				CurrentPrice:    executionPrice,
				InvestedAmount:  math.Round(totalAmount*100) / 100,
				CurrentValue:    math.Round(totalAmount*100) / 100,
				UnrealizedPnl:   0.0,
			}
		}
	} else if req.OrderType == "SELL" {
		existing, hExists := userHoldings[stock.Symbol]
		if !hExists || existing.Quantity < req.Quantity {
			owned := 0
			if hExists {
				owned = existing.Quantity
			}
			return models.PaperOrder{}, models.PortfolioSummary{}, fmt.Errorf(
				"insufficient holding quantity for %s (Owned: %d, Attempted: %d)", stock.Symbol, owned, req.Quantity,
			)
		}

		tradeRealizedPnl := (executionPrice - existing.AverageBuyPrice) * float64(req.Quantity)
		p.RealizedPnl += tradeRealizedPnl
		p.VirtualBalance += totalAmount

		existing.Quantity -= req.Quantity
		if existing.Quantity == 0 {
			delete(userHoldings, stock.Symbol)
		}
	} else {
		return models.PaperOrder{}, models.PortfolioSummary{}, errors.New("invalid order type, expected BUY or SELL")
	}

	order := models.PaperOrder{
		ID:             uuid.New().String(),
		StockSymbol:    stock.Symbol,
		OrderType:      req.OrderType,
		Quantity:       req.Quantity,
		ExecutionPrice: math.Round(executionPrice*100) / 100,
		TotalAmount:    math.Round(totalAmount*100) / 100,
		Status:         "EXECUTED",
		ExecutedAt:     now,
	}

	s.orders[userID] = append([]models.PaperOrder{order}, s.orders[userID]...)

	s.mu.Unlock()
	updatedPortfolio := s.GetOrCreatePortfolio(userID)
	s.mu.Lock()

	return order, updatedPortfolio, nil
}

func (s *PaperTradingService) GetOrders(userID string) []models.PaperOrder {
	s.GetOrCreatePortfolio(userID)

	s.mu.Lock()
	defer s.mu.Unlock()

	return s.orders[userID]
}

func (s *PaperTradingService) ResetPortfolio(userID string) models.PortfolioSummary {
	s.mu.Lock()
	s.portfolios[userID] = &models.PortfolioSummary{
		ID:             uuid.New().String(),
		UserID:         userID,
		VirtualBalance: InitialVirtualBalance,
		TotalInvested:  0.0,
		RealizedPnl:    0.0,
		UpdatedAt:      time.Now(),
	}
	s.holdings[userID] = make(map[string]*models.HoldingSummary)
	s.orders[userID] = make([]models.PaperOrder, 0)
	s.mu.Unlock()

	return s.GetOrCreatePortfolio(userID)
}
