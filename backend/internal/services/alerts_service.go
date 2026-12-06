package services

import (
	"errors"
	"sync"
	"time"

	"github.com/google/uuid"
	"stockpilot-backend/internal/models"
)

type AlertsService struct {
	mu            sync.Mutex
	marketService *MarketService
	alerts        map[string][]models.PriceAlert // userID -> alerts
}

func NewAlertsService(marketService *MarketService) *AlertsService {
	return &AlertsService{
		marketService: marketService,
		alerts:        make(map[string][]models.PriceAlert),
	}
}

func (s *AlertsService) GetAlerts(userID string) []models.PriceAlert {
	s.mu.Lock()
	defer s.mu.Unlock()

	userAlerts, exists := s.alerts[userID]
	if !exists {
		return make([]models.PriceAlert, 0)
	}
	return userAlerts
}

func (s *AlertsService) CreateAlert(userID string, req models.CreateAlertRequest) (models.PriceAlert, error) {
	stock, ok := s.marketService.GetStockBySymbol(req.Symbol)
	if !ok {
		return models.PriceAlert{}, errors.New("stock symbol not found")
	}

	if req.TargetValue <= 0 {
		return models.PriceAlert{}, errors.New("target value must be positive")
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	alert := models.PriceAlert{
		ID:          uuid.New().String(),
		StockSymbol: stock.Symbol,
		AlertType:   req.AlertType,
		TargetValue: req.TargetValue,
		IsActive:    true,
		CreatedAt:   time.Now(),
	}

	s.alerts[userID] = append(s.alerts[userID], alert)
	return alert, nil
}

func (s *AlertsService) DeleteAlert(userID string, alertID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	userAlerts, exists := s.alerts[userID]
	if !exists {
		return nil
	}

	filtered := make([]models.PriceAlert, 0, len(userAlerts))
	for _, alert := range userAlerts {
		if alert.ID != alertID {
			filtered = append(filtered, alert)
		}
	}

	s.alerts[userID] = filtered
	return nil
}
