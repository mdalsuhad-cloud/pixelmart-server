
    import express from "express";
    import cors from "cors";
    import helmet from "helmet";
    import morgan from "morgan";
    import rateLimit from "express-rate-limit";
    import { getAuth } from "./config/auth.js";
    import { toNodeHandler } from "better-auth/node";


    // Routes
    import reviews from "./routes/reviews.js";
    import products from "./routes/products.js";
    import sellers from "./routes/sellers.js";
    import orders from "./routes/orders.js";
    import payments from "./routes/payments.js";
    import downloads from "./routes/downloads.js";
    import ai from "./routes/ai.js";
    import dashboard from "./routes/dashboard.js";
    import admin from "./routes/admin.js";

    // Error handlers
    import {
      notFound,
      errorHandler,
    } from "./middleware/errors.js";

    const app = express();

    app.set("trust proxy", 1);

    // Allowed frontend origins
    const allowedOrigins = (
      process.env.CLIENT_URL || "http://localhost:3000"
    )
      .split(",")
      .map((origin) => origin.trim().replace(/\/$/, ""));

    // Security headers
    app.use(
      helmet({
        crossOriginResourcePolicy: {
          policy: "cross-origin",
        },
      })
    );

    // CORS configuration
    app.use(
      cors({
        origin: (origin, callback) => {
          // Allow requests without Origin (Postman, server-to-server)
          if (!origin) {
            return callback(null, true);
          }

          const normalizedOrigin = origin.replace(/\/$/, "");

          if (allowedOrigins.includes(normalizedOrigin)) {
            return callback(null, true);
          }

          return callback(
            new Error(`CORS blocked origin: ${origin}`)
          );
        },
        credentials: true,
        methods: [
          "GET",
          "POST",
          "PUT",
          "PATCH",
          "DELETE",
          "OPTIONS",
        ],
        allowedHeaders: [
          "Content-Type",
          "Authorization",
        ],
      })
    );

    // Request logger
    app.use(morgan("tiny"));

    // Root route
    app.get("/", (req, res) => {
      res.status(200).json({
        success: true,
        message: "Welcome to PixelMart API",
        status: "running",
      });
    });

    // Health check
    app.get("/health", (req, res) => {
      res.status(200).json({
        success: true,
        name: "PixelMart API",
        status: "healthy",
      });
    });

    // Better Auth handler
    app.all("/api/auth/{*any}", (req, res) => {
      return toNodeHandler(getAuth())(req, res);
    });

    // JSON middleware
    app.use(
      express.json({
        limit: "2mb",
      })
    );

    // API rate limiter
    app.use(
      "/api/",
      rateLimit({
        windowMs: 60 * 1000,
        limit: 120,
        standardHeaders: true,
        legacyHeaders: false,
      })
    );

    // API routes
    app.use("/api/products", products);
    app.use("/api/sellers", sellers);
    app.use("/api/orders", orders);
    app.use("/api/payments", payments);
    app.use("/api/downloads", downloads);
    app.use("/api/ai", ai);
    app.use("/api/dashboard", dashboard);
    app.use("/api/admin", admin);
    app.use("/api/reviews", reviews);
    // 404 handler
    app.use(notFound);

    // Global error handler
    app.use(errorHandler);

    export default app;
