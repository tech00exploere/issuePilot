package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"stockpilot-backend/internal/services"
)

type MarketHandler struct {
	marketService *services.MarketService
}

func NewMarketHandler(marketService *services.MarketService) *MarketHandler {
	return &MarketHandler{marketService: marketService}
}

func (h *MarketHandler) GetOverview(c *gin.Context) {
	overview := h.marketService.GetMarketOverview()
	c.JSON(http.StatusOK, overview)
}

func (h *MarketHandler) SearchStocks(c *gin.Context) {
	q := c.Query("q")
	stocks := h.marketService.SearchStocks(q)
	c.JSON(http.StatusOK, gin.H{"stocks": stocks})
}

func (h *MarketHandler) GetStockBySymbol(c *gin.Context) {
	symbol := c.Param("symbol")
	stock, exists := h.marketService.GetStockBySymbol(symbol)
	if !exists {
		c.JSON(http.StatusNotFound, gin.H{"message": "Stock symbol not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"stock": stock})
}

func (h *MarketHandler) GetStockHistory(c *gin.Context) {
	symbol := c.Param("symbol")
	period := c.DefaultQuery("period", "1M")
	history := h.marketService.GenerateCandleHistory(symbol, period)
	c.JSON(http.StatusOK, gin.H{
		"symbol":  symbol,
		"period":  period,
		"history": history,
	})
}
