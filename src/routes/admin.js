
import { Router } from "express";
import { ObjectId } from "mongodb";

import { getDB } from "../config/db.js";
import { verifyToken, verifyAdmin } from "../middleware/auth.js";

const router = Router();

// All routes require authenticated admin access
router.use(verifyToken, verifyAdmin);

// ========================================
// GET ALL USERS
// ========================================
router.get("/users", async (req, res, next) => {
  try {
    const users = await getDB()
      .collection("user")
      .find(
        {},
        {
          projection: {
            name: 1,
            email: 1,
            role: 1,
            status: 1,
            createdAt: 1,
          },
        }
      )
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();

    res.json({
      success: true,
      count: users.length,
      users,
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// REVIEW PRODUCT
// ========================================
router.patch("/products/:id/review", async (req, res, next) => {
  try {
    const { id } = req.params;

    const decision =
      typeof req.body?.decision === "string"
        ? req.body.decision.trim()
        : "";

    const reason =
      typeof req.body?.reason === "string"
        ? req.body.reason.trim()
        : "";

    // Validate MongoDB ObjectId
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    // Validate decision
    const allowedDecisions = [
      "approved",
      "rejected",
      "archived",
    ];

    if (!allowedDecisions.includes(decision)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product decision",
      });
    }

    // Rejection requires a reason
    if (decision === "rejected" && !reason) {
      return res.status(400).json({
        success: false,
        message: "Rejection reason is required",
      });
    }

    const db = getDB();

    const result = await db.collection("products").updateOne(
      {
        _id: new ObjectId(id),
        status: {
          $in: ["pending", "approved", "rejected"],
        },
      },
      {
        $set: {
          status: decision,
          rejectionReason:
            decision === "rejected" ? reason : "",
          reviewedBy: req.user.id,
          reviewedAt: new Date(),
          updatedAt: new Date(),
        },
      }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Product not found or cannot be reviewed",
      });
    }

    res.json({
      success: true,
      message: `Product ${decision} successfully`,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
