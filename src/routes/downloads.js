import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../config/db.js";
import { verifyToken, verifyBuyer } from "../middleware/auth.js";
import { createDownloadUrl } from "../services/storage.js";
const router = Router();
router.get("/:productId", verifyToken, verifyBuyer, async (req, res, next) => {
  try {
    if (!ObjectId.isValid(req.params.productId))
      return res.status(404).json({ message: "Product not found" });
    const order = await getDB()
      .collection("orders")
      .findOne({
        buyerId: req.user.id,
        paymentStatus: "paid",
        "items.productId": new ObjectId(req.params.productId),
      });
    if (!order)
      return res
        .status(403)
        .json({ message: "Purchase required before download" });
    const item = order.items.find(
      (x) => String(x.productId) === req.params.productId,
    );
    const url = await createDownloadUrl(item.privateFileKey);
    res.json({ url, expiresIn: 90 });
  } catch (e) {
    next(e);
  }
});
export default router;
