package services

import (
	"errors"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"stockpilot-backend/internal/models"
)

type JournalService struct {
	mu      sync.Mutex
	entries map[string][]models.JournalEntry // userID -> entries
}

func NewJournalService() *JournalService {
	return &JournalService{
		entries: make(map[string][]models.JournalEntry),
	}
}

func (s *JournalService) GetJournalEntries(userID string) []models.JournalEntry {
	s.mu.Lock()
	defer s.mu.Unlock()

	userEntries, exists := s.entries[userID]
	if !exists {
		return make([]models.JournalEntry, 0)
	}
	return userEntries
}

func (s *JournalService) CreateJournalEntry(userID string, req models.CreateJournalRequest) (models.JournalEntry, error) {
	if strings.TrimSpace(req.Title) == "" {
		return models.JournalEntry{}, errors.New("title is required")
	}
	if strings.TrimSpace(req.Content) == "" {
		return models.JournalEntry{}, errors.New("content is required")
	}

	var symbol *string
	if strings.TrimSpace(req.StockSymbol) != "" {
		sym := strings.ToUpper(strings.TrimSpace(req.StockSymbol))
		symbol = &sym
	}

	var rationale *string
	if strings.TrimSpace(req.TradeRationale) != "" {
		rat := strings.TrimSpace(req.TradeRationale)
		rationale = &rat
	}

	now := time.Now()

	s.mu.Lock()
	defer s.mu.Unlock()

	entry := models.JournalEntry{
		ID:             uuid.New().String(),
		StockSymbol:    symbol,
		Title:          strings.TrimSpace(req.Title),
		Content:        strings.TrimSpace(req.Content),
		TradeRationale: rationale,
		PriceTarget:    req.PriceTarget,
		CreatedAt:      now,
		UpdatedAt:      now,
	}

	s.entries[userID] = append([]models.JournalEntry{entry}, s.entries[userID]...)
	return entry, nil
}

func (s *JournalService) DeleteJournalEntry(userID string, entryID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	userEntries, exists := s.entries[userID]
	if !exists {
		return nil
	}

	filtered := make([]models.JournalEntry, 0, len(userEntries))
	for _, entry := range userEntries {
		if entry.ID != entryID {
			filtered = append(filtered, entry)
		}
	}

	s.entries[userID] = filtered
	return nil
}
