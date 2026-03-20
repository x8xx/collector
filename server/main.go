package main

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/gin-gonic/gin"
	_ "github.com/lib/pq"
	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"
)

var db *sql.DB
var minioClient *minio.Client

const bucketName = "collector"

type CollectRequest struct {
	Identifier string `json:"identifier" binding:"required"`
	Data       string `json:"data" binding:"required"`
	Format     string `json:"format" binding:"required,oneof=raw url file"`
	Profile    string `json:"profile" binding:"required"`
}

func main() {
	initDB()
	defer db.Close()

	initMinio()

	r := gin.Default()

	v1 := r.Group("/api/v1")
	{
		v1.GET("/health", healthHandler)
		v1.POST("/collect", collectHandler)
		v1.POST("/upload", uploadHandler)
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

func collectHandler(c *gin.Context) {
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

func initMinio() {
	endpoint := os.Getenv("MINIO_ENDPOINT")
	if endpoint == "" {
		endpoint = "localhost:9000"
	}

	accessKey := os.Getenv("MINIO_ACCESS_KEY")
	if accessKey == "" {
		accessKey = "collector"
	}

	secretKey := os.Getenv("MINIO_SECRET_KEY")
	if secretKey == "" {
		secretKey = "collector"
	}

	var err error
	minioClient, err = minio.New(endpoint, &minio.Options{
		Creds:  credentials.NewStaticV4(accessKey, secretKey, ""),
		Secure: false,
	})
	if err != nil {
		log.Fatalf("Failed to create MinIO client: %v", err)
	}

	// バケットが存在しない場合は作成
	ctx := context.Background()
	exists, err := minioClient.BucketExists(ctx, bucketName)
	if err != nil {
		log.Fatalf("Failed to check bucket: %v", err)
	}

	if !exists {
		err = minioClient.MakeBucket(ctx, bucketName, minio.MakeBucketOptions{})
		if err != nil {
			log.Fatalf("Failed to create bucket: %v", err)
		}
		log.Printf("Created bucket: %s", bucketName)
	}

	log.Println("Connected to MinIO")
}

func uploadHandler(c *gin.Context) {
	file, header, err := c.Request.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "File is required",
		})
		return
	}
	defer file.Close()

	// プロファイル名をバケット名として使用（指定がなければデフォルト）
	profile := c.PostForm("profile")
	if profile == "" {
		profile = bucketName
	}

	// パスを取得（指定がなければタイムスタンプ + 拡張子）
	objectName := c.PostForm("path")
	if objectName == "" {
		ext := filepath.Ext(header.Filename)
		objectName = fmt.Sprintf("%d%s", time.Now().UnixNano(), ext)
	}

	// バケットが存在しない場合は作成
	ctx := context.Background()
	exists, err := minioClient.BucketExists(ctx, profile)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to check bucket",
		})
		log.Printf("MinIO bucket check error: %v", err)
		return
	}
	if !exists {
		err = minioClient.MakeBucket(ctx, profile, minio.MakeBucketOptions{})
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{
				"error": "Failed to create bucket",
			})
			log.Printf("MinIO bucket creation error: %v", err)
			return
		}
	}

	// MinIOにアップロード
	info, err := minioClient.PutObject(ctx, profile, objectName, file, header.Size, minio.PutObjectOptions{
		ContentType: header.Header.Get("Content-Type"),
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to upload file",
		})
		log.Printf("MinIO upload error: %v", err)
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"profile": info.Bucket,
		"object":  info.Key,
		"size":    info.Size,
		"url":     fmt.Sprintf("http://localhost:9000/%s/%s", profile, objectName),
	})
}
