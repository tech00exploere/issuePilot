package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"stockpilot-backend/internal/models"
	"stockpilot-backend/internal/services"
)

type JournalHandler struct {
	journalService *services.JournalService
}

func NewJournalHandler(journalService *services.JournalService) *JournalHandler {
	return &JournalHandler{journalService: journalService}
}

func (h *JournalHandler) GetJournalEntries(c *gin.Context) {
	userID := c.GetString("userID")
	entries := h.journalService.GetJournalEntries(userID)
	c.JSON(http.StatusOK, gin.H{"entries": entries})
}

func (h *JournalHandler) CreateJournalEntry(c *gin.Context) {
	userID := c.GetString("userID")
	var req models.CreateJournalRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": err.Error()})
		return
	}

	entry, err := h.journalService.CreateJournalEntry(userID, req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"entry": entry})
}

func (h *JournalHandler) DeleteJournalEntry(c *gin.Context) {
	userID := c.GetString("userID")
	entryID := c.Param("id")

	err := h.journalService.DeleteJournalEntry(userID, entryID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"ok": true})
}
