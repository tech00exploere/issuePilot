package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"stockpilot-backend/internal/models"
	"stockpilot-backend/internal/services"
)

type PaperTradingHandler struct {
	paperTradingService *services.PaperTradingService
}

func NewPaperTradingHandler(paperTradingService *services.PaperTradingService) *PaperTradingHandler {
	return &PaperTradingHandler{paperTradingService: paperTradingService}
}

func (h *PaperTradingHandler) GetPortfolio(c *gin.Context) {
	userID := c.GetString("userID")
	portfolio := h.paperTradingService.GetOrCreatePortfolio(userID)
	c.JSON(http.StatusOK, gin.H{"portfolio": portfolio})
}

func (h *PaperTradingHandler) GetHoldings(c *gin.Context) {
	userID := c.GetString("userID")
	holdings := h.paperTradingService.GetHoldings(userID)
	c.JSON(http.StatusOK, gin.H{"holdings": holdings})
}

func (h *PaperTradingHandler) ExecuteOrder(c *gin.Context) {
	userID := c.GetString("userID")
	var req models.OrderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": err.Error()})
		return
	}

	order, portfolio, err := h.paperTradingService.ExecuteOrder(userID, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"order":     order,
		"portfolio": portfolio,
	})
}

func (h *PaperTradingHandler) GetOrders(c *gin.Context) {
	userID := c.GetString("userID")
	orders := h.paperTradingService.GetOrders(userID)
	c.JSON(http.StatusOK, gin.H{"orders": orders})
}

func (h *PaperTradingHandler) ResetPortfolio(c *gin.Context) {
	userID := c.GetString("userID")
	portfolio := h.paperTradingService.ResetPortfolio(userID)
	c.JSON(http.StatusOK, gin.H{"portfolio": portfolio})
}
