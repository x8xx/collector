package main

import (
	"database/sql"
	"log"
	"net/http"
	"os"

	"github.com/gin-gonic/gin"
	_ "github.com/lib/pq"
)

var db *sql.DB

type CollectRequest struct {
	Identifier string `json:"identifier" binding:"required"`
	Data       string `json:"data" binding:"required"`
	Format     string `json:"format" binding:"required,oneof=raw url"`
	Profile    string `json:"profile" binding:"required"`
}

func main() {
	initDB()
	defer db.Close()

	r := gin.Default()

	v1 := r.Group("/api/v1")
	{
		v1.GET("/health", healthHandler)
		v1.POST("/collector", collectorHandler)
	}

	r.Run(":3000")
}

func initDB() {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = "postgres://collector:collector@localhost:5432/collector?sslmode=disable"
	}

	var err error
	db, err = sql.Open("postgres", dsn)
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}

	if err = db.Ping(); err != nil {
		log.Fatalf("Failed to ping database: %v", err)
	}

	log.Println("Connected to database")
}

func healthHandler(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"status": "ok",
	})
}

func collectorHandler(c *gin.Context) {
	var req CollectRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": err.Error(),
		})
		return
	}

	var id int
	err := db.QueryRow(
		"INSERT INTO collected_items (identifier, data, format, profile) VALUES ($1, $2, $3, $4) RETURNING id",
		req.Identifier, req.Data, req.Format, req.Profile,
	).Scan(&id)

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to save data",
		})
		log.Printf("Database error: %v", err)
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"id":      id,
		"message": "Data collected successfully",
	})
}
