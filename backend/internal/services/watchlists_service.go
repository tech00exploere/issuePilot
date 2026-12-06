package services

import (
	"errors"
	"strings"
	"sync"

	"github.com/google/uuid"
	"stockpilot-backend/internal/models"
)

type WatchlistsService struct {
	mu            sync.Mutex
	marketService *MarketService
	watchlists    map[string][]*models.WatchlistSummary // userID -> watchlists
}

func NewWatchlistsService(marketService *MarketService) *WatchlistsService {
	return &WatchlistsService{
		marketService: marketService,
		watchlists:    make(map[string][]*models.WatchlistSummary),
	}
}

func (s *WatchlistsService) GetWatchlists(userID string) []*models.WatchlistSummary {
	s.mu.Lock()
	defer s.mu.Unlock()

	userWls, exists := s.watchlists[userID]
	if !exists || len(userWls) == 0 {
		defaultWl := &models.WatchlistSummary{
			ID:       uuid.New().String(),
			Name:     "My Watchlist",
			Position: 0,
			Items:    make([]models.StockSummary, 0),
		}

		for _, sym := range []string{"RELIANCE", "TCS", "INFY"} {
			if stock, ok := s.marketService.GetStockBySymbol(sym); ok {
				defaultWl.Items = append(defaultWl.Items, stock)
			}
		}

		s.watchlists[userID] = []*models.WatchlistSummary{defaultWl}
		return s.watchlists[userID]
	}

	return userWls
}

func (s *WatchlistsService) CreateWatchlist(userID string, name string) (*models.WatchlistSummary, error) {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" {
		return nil, errors.New("watchlist name cannot be empty")
	}

	s.GetWatchlists(userID)

	s.mu.Lock()
	defer s.mu.Unlock()

	wl := &models.WatchlistSummary{
		ID:       uuid.New().String(),
		Name:     trimmed,
		Position: len(s.watchlists[userID]),
		Items:    make([]models.StockSummary, 0),
	}

	s.watchlists[userID] = append(s.watchlists[userID], wl)
	return wl, nil
}

func (s *WatchlistsService) AddStock(userID string, watchlistID string, symbol string) (*models.WatchlistSummary, error) {
	stock, ok := s.marketService.GetStockBySymbol(symbol)
	if !ok {
		return nil, errors.New("stock not found")
	}

	wls := s.GetWatchlists(userID)

	s.mu.Lock()
	defer s.mu.Unlock()

	var target *models.WatchlistSummary
	for _, wl := range wls {
		if wl.ID == watchlistID {
			target = wl
			break
		}
	}

	if target == nil {
		return nil, errors.New("watchlist not found")
	}

	for _, item := range target.Items {
		if strings.EqualFold(item.Symbol, stock.Symbol) {
			return target, nil // already added
		}
	}

	target.Items = append(target.Items, stock)
	return target, nil
}

func (s *WatchlistsService) RemoveStock(userID string, watchlistID string, symbol string) (*models.WatchlistSummary, error) {
	wls := s.GetWatchlists(userID)

	s.mu.Lock()
	defer s.mu.Unlock()

	var target *models.WatchlistSummary
	for _, wl := range wls {
		if wl.ID == watchlistID {
			target = wl
			break
		}
	}

	if target == nil {
		return nil, errors.New("watchlist not found")
	}

	filtered := make([]models.StockSummary, 0, len(target.Items))
	for _, item := range target.Items {
		if !strings.EqualFold(item.Symbol, symbol) {
			filtered = append(filtered, item)
		}
	}

	target.Items = filtered
	return target, nil
}

func (s *WatchlistsService) DeleteWatchlist(userID string, watchlistID string) error {
	s.GetWatchlists(userID)

	s.mu.Lock()
	defer s.mu.Unlock()

	filtered := make([]*models.WatchlistSummary, 0)
	for _, wl := range s.watchlists[userID] {
		if wl.ID != watchlistID {
			filtered = append(filtered, wl)
		}
	}

	s.watchlists[userID] = filtered
	return nil
}
