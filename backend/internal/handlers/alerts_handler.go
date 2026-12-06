package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"stockpilot-backend/internal/models"
	"stockpilot-backend/internal/services"
)

type AlertsHandler struct {
	alertsService *services.AlertsService
}

func NewAlertsHandler(alertsService *services.AlertsService) *AlertsHandler {
	return &AlertsHandler{alertsService: alertsService}
}

func (h *AlertsHandler) GetAlerts(c *gin.Context) {
	userID := c.GetString("userID")
	alerts := h.alertsService.GetAlerts(userID)
	c.JSON(http.StatusOK, gin.H{"alerts": alerts})
}

func (h *AlertsHandler) CreateAlert(c *gin.Context) {
	userID := c.GetString("userID")
	var req models.CreateAlertRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": err.Error()})
		return
	}

	alert, err := h.alertsService.CreateAlert(userID, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"alert": alert})
}

func (h *AlertsHandler) DeleteAlert(c *gin.Context) {
	userID := c.GetString("userID")
	alertID := c.Param("id")

	err := h.alertsService.DeleteAlert(userID, alertID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"ok": true})
}
