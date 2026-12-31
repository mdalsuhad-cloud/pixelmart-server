
import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../config/db.js";
import { verifyToken, verifyBuyer } from "../middleware/auth.js";

const router = Router();

// Get buyer's reviews and products eligible for review
router.get("/my", verifyToken, verifyBuyer, async (req, res, next) => {
  try {
    const db = getDB();
    const buyerId = req.user.id;

    const [reviews, orders] = await Promise.all([
      db.collection("reviews")
        .find({ buyerId })
        .sort({ createdAt: -1 })
        .toArray(),

      db.collection("orders")
        .find({
          buyerId,
          paymentStatus: "paid",
          orderStatus: "completed",
        })
        .toArray(),
    ]);

    const reviewedIds = new Set(
      reviews.map((review) => String(review.productId))
    );

    const purchasedProducts = new Map();

    for (const order of orders) {
      for (const item of order.items || []) {
        const productId = String(item.productId);

        if (!ObjectId.isValid(productId) || reviewedIds.has(productId)) {
          continue;
        }

        if (!purchasedProducts.has(productId)) {
          purchasedProducts.set(productId, {
            productId,
            productName: item.name,
            orderId: String(order._id),
            purchasedAt: order.paidAt || order.createdAt,
          });
        }
      }
    }

    const eligibleIds = [...purchasedProducts.keys()].map(
      (id) => new ObjectId(id)
    );

    let eligibleProducts = [];

    if (eligibleIds.length) {
      const products = await db.collection("products")
        .find({ _id: { $in: eligibleIds } })
        .project({
          name: 1,
          thumbnailUrl: 1,
          category: 1,
          averageRating: 1,
        })
        .toArray();

      eligibleProducts = products.map((product) => {
        const purchase = purchasedProducts.get(String(product._id));

        return {
          ...purchase,
          productName: product.name || purchase.productName,
          thumbnailUrl: product.thumbnailUrl || "",
          category: product.category || "",
          averageRating: product.averageRating || 0,
        };
      });
    }

    res.json({ reviews, eligibleProducts });
  } catch (error) {
    next(error);
  }
});

// Submit a product review
router.post("/", verifyToken, verifyBuyer, async (req, res, next) => {
  try {
    const { productId, rating, comment } = req.body;

    if (!ObjectId.isValid(productId)) {
      return res.status(400).json({
        message: "Invalid product",
      });
    }

    const numericRating = Number(rating);
    const reviewComment = String(comment || "").trim();

    if (
      !Number.isInteger(numericRating) ||
      numericRating < 1 ||
      numericRating > 5
    ) {
      return res.status(400).json({
        message: "Rating must be between 1 and 5",
      });
    }

    if (!reviewComment || reviewComment.length > 1000) {
      return res.status(400).json({
        message: "Review must be between 1 and 1000 characters",
      });
    }

    const db = getDB();
    const buyerId = req.user.id;
    const productObjectId = new ObjectId(productId);

    // Verify that the buyer purchased and paid for this product
    const order = await db.collection("orders").findOne({
      buyerId,
      paymentStatus: "paid",
      orderStatus: "completed",
      "items.productId": productObjectId,
    });

    if (!order) {
      return res.status(403).json({
        message: "You can review only products you have purchased and paid for",
      });
    }

    const product = await db.collection("products").findOne({
      _id: productObjectId,
    });

    if (!product) {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    const existingReview = await db.collection("reviews").findOne({
      buyerId,
      productId: productObjectId,
    });

    if (existingReview) {
      return res.status(409).json({
        message: "You have already reviewed this product",
      });
    }

    await db.collection("reviews").insertOne({
      buyerId,
      buyerName: req.user.name || "Buyer",
      productId: productObjectId,
      productName: product.name,
      rating: numericRating,
      comment: reviewComment,
      createdAt: new Date(),
    });

    // Recalculate product rating
    const ratingStats = await db.collection("reviews").aggregate([
      { $match: { productId: productObjectId } },
      {
        $group: {
          _id: "$productId",
          averageRating: { $avg: "$rating" },
          reviewCount: { $sum: 1 },
        },
      },
    ]).toArray();

    const stats = ratingStats[0];

    await db.collection("products").updateOne(
      { _id: productObjectId },
      {
        $set: {
          averageRating: Number(stats.averageRating.toFixed(2)),
          reviewCount: stats.reviewCount,
        },
      }
    );

    res.status(201).json({
      message: "Review submitted successfully",
    });
  } catch (error) {
    next(error);
  }
});

export default router;
