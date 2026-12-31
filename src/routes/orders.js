import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../config/db.js";
import { verifyToken, verifyBuyer } from "../middleware/auth.js";
const router = Router();
router.get("/my", verifyToken, verifyBuyer, async (req, res, next) => {
  try {
    const orders = await getDB()
      .collection("orders")
      .find({ buyerId: req.user.id })
      .sort({ createdAt: -1 })
      .toArray();
    res.json({ orders });
  } catch (e) {
    next(e);
  }
});
router.post("/", verifyToken, verifyBuyer, async (req, res, next) => {
  try {
    const ids = (req.body.productIds || [])
      .filter(ObjectId.isValid)
      .map((x) => new ObjectId(x));
    if (!ids.length)
      return res.status(400).json({ message: "Select at least one product" });
    const products = await getDB()
      .collection("products")
      .find({ _id: { $in: ids }, status: "approved", isActive: true })
      .toArray();
    if (products.length !== ids.length)
      return res
        .status(400)
        .json({ message: "One or more products are unavailable" });
    const items = products.map((p) => ({
      productId: p._id,
      sellerId: p.sellerId,
      name: p.name,
      unitPrice: Number(p.discountPrice ?? p.price),
      privateFileKey: p.privateFileKey,
    }));
    const total = items.reduce((s, x) => s + x.unitPrice, 0);
    const r = await getDB()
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
    res
      .status(201)
      .json({ orderId: r.insertedId, totalAmount: total, currency: "BDT" });
  } catch (e) {
    next(e);
  }
});
export default router;
