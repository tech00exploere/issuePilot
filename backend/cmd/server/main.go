package main

import (
	"log"
	"net/http"
	"os"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"stockpilot-backend/internal/handlers"
	"stockpilot-backend/internal/middleware"
	"stockpilot-backend/internal/services"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "4000"
	}

	router := gin.Default()

	// CORS Setup
	config := cors.DefaultConfig()
	config.AllowAllOrigins = true
	config.AllowCredentials = true
	config.AllowHeaders = []string{"Origin", "Content-Length", "Content-Type", "Authorization", "Accept"}
	config.AllowMethods = []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"}
	router.Use(cors.New(config))

	// Instantiate Services
	marketService := services.NewMarketService()
	paperTradingService := services.NewPaperTradingService(marketService)
	watchlistsService := services.NewWatchlistsService(marketService)
	alertsService := services.NewAlertsService(marketService)
	journalService := services.NewJournalService()

	// Instantiate Handlers
	authHandler := handlers.NewAuthHandler()
	marketHandler := handlers.NewMarketHandler(marketService)
	paperTradingHandler := handlers.NewPaperTradingHandler(paperTradingService)
	watchlistsHandler := handlers.NewWatchlistsHandler(watchlistsService)
	alertsHandler := handlers.NewAlertsHandler(alertsService)
	journalHandler := handlers.NewJournalHandler(journalService)

	// Root Route
	router.GET("/", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"service": "stockpilot-go-api",
			"status":  "running",
			"health":  "/api/health",
		})
	})

	api := router.Group("/api")
	{
		// Health & Config
		api.GET("/health", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{
				"status":  "ok",
				"service": "stockpilot-go-api",
			})
		})

		// Auth Routes
		auth := api.Group("/auth")
		{
			auth.GET("/config", authHandler.Config)
			auth.POST("/register", authHandler.Register)
			auth.POST("/login", authHandler.Login)
			auth.POST("/pat", authHandler.Login) // compatibility with quickstart
			auth.GET("/me", middleware.AuthRequired(), authHandler.Me)
		}

		// Market Routes
		api.GET("/market/overview", middleware.AuthRequired(), marketHandler.GetOverview)
		api.GET("/stocks/search", middleware.AuthRequired(), marketHandler.SearchStocks)
		api.GET("/stocks/:symbol", middleware.AuthRequired(), marketHandler.GetStockBySymbol)
		api.GET("/stocks/:symbol/history", middleware.AuthRequired(), marketHandler.GetStockHistory)

		// Paper Trading Routes
		api.GET("/portfolio", middleware.AuthRequired(), paperTradingHandler.GetPortfolio)
		api.GET("/portfolio/holdings", middleware.AuthRequired(), paperTradingHandler.GetHoldings)
		api.POST("/paper-trading/orders", middleware.AuthRequired(), paperTradingHandler.ExecuteOrder)
		api.GET("/paper-trading/orders", middleware.AuthRequired(), paperTradingHandler.GetOrders)
		api.POST("/paper-trading/reset", middleware.AuthRequired(), paperTradingHandler.ResetPortfolio)

		// Watchlist Routes
		api.GET("/watchlists", middleware.AuthRequired(), watchlistsHandler.GetWatchlists)
		api.POST("/watchlists", middleware.AuthRequired(), watchlistsHandler.CreateWatchlist)
		api.POST("/watchlists/:id/stocks", middleware.AuthRequired(), watchlistsHandler.AddStock)
		api.DELETE("/watchlists/:id/stocks/:symbol", middleware.AuthRequired(), watchlistsHandler.RemoveStock)
		api.DELETE("/watchlists/:id", middleware.AuthRequired(), watchlistsHandler.DeleteWatchlist)

		// Alert Routes
		api.GET("/alerts", middleware.AuthRequired(), alertsHandler.GetAlerts)
		api.POST("/alerts", middleware.AuthRequired(), alertsHandler.CreateAlert)
		api.DELETE("/alerts/:id", middleware.AuthRequired(), alertsHandler.DeleteAlert)

		// Journal Routes
		api.GET("/journal", middleware.AuthRequired(), journalHandler.GetJournalEntries)
		api.POST("/journal", middleware.AuthRequired(), journalHandler.CreateJournalEntry)
		api.DELETE("/journal/:id", middleware.AuthRequired(), journalHandler.DeleteJournalEntry)
	}

	log.Printf("StockPilot Go API listening on http://localhost:%s/api", port)
	if err := router.Run(":" + port); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
