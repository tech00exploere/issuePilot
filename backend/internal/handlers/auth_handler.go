package handlers

import (
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"stockpilot-backend/internal/middleware"
	"stockpilot-backend/internal/models"
)

type AuthHandler struct {
	mu    sync.Mutex
	users map[string]models.User // email -> user
}

func NewAuthHandler() *AuthHandler {
	h := &AuthHandler{
		users: make(map[string]models.User),
	}

	// Seed demo user
	demoPass, _ := bcrypt.GenerateFromPassword([]byte("demo123456"), bcrypt.DefaultCost)
	h.users["demo@stockpilot.com"] = models.User{
		ID:           "demo-user-id-001",
		Email:        "demo@stockpilot.com",
		PasswordHash: string(demoPass),
		DisplayName:  "Demo Trader",
		CreatedAt:    time.Now(),
	}

	return h
}

func (h *AuthHandler) Register(c *gin.Context) {
	var req models.RegisterRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": err.Error()})
		return
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))

	h.mu.Lock()
	defer h.mu.Unlock()

	if _, exists := h.users[email]; exists {
		c.JSON(http.StatusBadRequest, gin.H{"message": "User with this email already exists"})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Failed to hash password"})
		return
	}

	user := models.User{
		ID:           uuid.New().String(),
		Email:        email,
		PasswordHash: string(hash),
		DisplayName:  strings.TrimSpace(req.DisplayName),
		CreatedAt:    time.Now(),
	}

	h.users[email] = user

	token, err := middleware.GenerateToken(user.ID, user.Email)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Failed to generate token"})
		return
	}

	c.JSON(http.StatusOK, models.AuthResponse{
		User:  user,
		Token: token,
	})
}

func (h *AuthHandler) Login(c *gin.Context) {
	var req models.LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": err.Error()})
		return
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))

	h.mu.Lock()
	user, exists := h.users[email]
	h.mu.Unlock()

	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Invalid email or password"})
		return
	}

	err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password))
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Invalid email or password"})
		return
	}

	token, err := middleware.GenerateToken(user.ID, user.Email)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Failed to generate token"})
		return
	}

	c.JSON(http.StatusOK, models.AuthResponse{
		User:  user,
		Token: token,
	})
}

func (h *AuthHandler) Me(c *gin.Context) {
	userID := c.GetString("userID")
	email := c.GetString("email")

	h.mu.Lock()
	user, exists := h.users[email]
	h.mu.Unlock()

	if !exists {
		user = models.User{
			ID:          userID,
			Email:       email,
			DisplayName: "StockPilot User",
			CreatedAt:   time.Now(),
		}
	}

	c.JSON(http.StatusOK, gin.H{"user": user})
}

func (h *AuthHandler) Config(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"oauthConfigured":      false,
		"patEnabled":           true,
		"mobileRedirectScheme": "stockpilot",
	})
}
