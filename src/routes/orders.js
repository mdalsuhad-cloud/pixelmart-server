
import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../config/db.js";
import { verifyToken, verifyBuyer } from "../middleware/auth.js";

const router = Router();

// Get logged-in buyer's orders
router.get("/my", verifyToken, verifyBuyer, async (req, res, next) => {
  try {
    const orders = await getDB()
      .collection("orders")
      .find({ buyerId: req.user.id })
      .sort({ createdAt: -1 })
      .toArray();

    res.json({ orders });
  } catch (error) {
    next(error);
  }
});

// Create a new order
router.post("/", verifyToken, verifyBuyer, async (req, res, next) => {
  try {
    const ids = (req.body.productIds || [])
      .filter(ObjectId.isValid)
      .map((id) => new ObjectId(id));

    if (!ids.length) {
      return res.status(400).json({
        message: "Select at least one product",
      });
    }

    const products = await getDB()
      .collection("products")
      .find({
        _id: { $in: ids },
        status: "approved",
        isActive: true,
      })
      .toArray();

    if (products.length !== ids.length) {
      return res.status(400).json({
        message: "One or more products are unavailable",
      });
    }

    const items = products.map((product) => ({
      productId: product._id,
      sellerId: product.sellerId,
      name: product.name,
      unitPrice: Number(product.discountPrice ?? product.price),
      privateFileKey: product.privateFileKey,
    }));

    const total = items.reduce(
      (sum, item) => sum + item.unitPrice,
      0
    );

    const result = await getDB()
      .collection("orders")
      .insertOne({
        buyerId: req.user.id,
        items,
        totalAmount: total,
        currency: "BDT",
        paymentStatus: "pending",
        orderStatus: "pending",
        createdAt: new Date(),
      });

    res.status(201).json({
      orderId: result.insertedId,
      totalAmount: total,
      currency: "BDT",
    });
  } catch (error) {
    next(error);
  }
});

export default router;
