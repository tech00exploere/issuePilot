package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"stockpilot-backend/internal/models"
	"stockpilot-backend/internal/services"
)

type WatchlistsHandler struct {
	watchlistsService *services.WatchlistsService
}

func NewWatchlistsHandler(watchlistsService *services.WatchlistsService) *WatchlistsHandler {
	return &WatchlistsHandler{watchlistsService: watchlistsService}
}

func (h *WatchlistsHandler) GetWatchlists(c *gin.Context) {
	userID := c.GetString("userID")
	watchlists := h.watchlistsService.GetWatchlists(userID)
	c.JSON(http.StatusOK, gin.H{"watchlists": watchlists})
}

func (h *WatchlistsHandler) CreateWatchlist(c *gin.Context) {
	userID := c.GetString("userID")
	var req models.CreateWatchlistRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": err.Error()})
		return
	}

	wl, err := h.watchlistsService.CreateWatchlist(userID, req.Name)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"watchlist": wl})
}

func (h *WatchlistsHandler) AddStock(c *gin.Context) {
	userID := c.GetString("userID")
	watchlistID := c.Param("id")

	var req models.AddStockRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": err.Error()})
		return
	}

	wl, err := h.watchlistsService.AddStock(userID, watchlistID, req.Symbol)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"watchlist": wl})
}

func (h *WatchlistsHandler) RemoveStock(c *gin.Context) {
	userID := c.GetString("userID")
	watchlistID := c.Param("id")
	symbol := c.Param("symbol")

	wl, err := h.watchlistsService.RemoveStock(userID, watchlistID, symbol)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"watchlist": wl})
}

func (h *WatchlistsHandler) DeleteWatchlist(c *gin.Context) {
	userID := c.GetString("userID")
	watchlistID := c.Param("id")

	err := h.watchlistsService.DeleteWatchlist(userID, watchlistID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"ok": true})
}
