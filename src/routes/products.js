import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../config/db.js";
import { verifyToken, verifySeller } from "../middleware/auth.js";
const router = Router();
router.get("/featured", async (req, res, next) => {
  try {
    const products = await getDB()
      .collection("products")
      .find({ status: "approved", isActive: true })
      .sort({ featuredScore: -1, createdAt: -1 })
      .limit(6)
      .toArray();
    res.json({ products });
  } catch (e) {
    next(e);
  }
});
router.get("/trending", async (req, res, next) => {
  try {
    const products = await getDB()
      .collection("products")
      .find({ status: "approved", isActive: true })
      .sort({ totalSales: -1 })
      .limit(8)
      .toArray();
    res.json({ products });
  } catch (e) {
    next(e);
  }
});
router.get("/", async (req, res, next) => {
  try {
    const {
      search = "",
      category = "",
      minPrice,
      maxPrice,
      rating,
      fileType,
      sort = "recent",
      page = "1",
      limit = "12",
    } = req.query;
    const filter = { status: "approved", isActive: true };
    if (category) filter.category = category;
    if (fileType) filter.fileType = fileType;
    if (rating) filter.averageRating = { $gte: Number(rating) };
    const price = {};
    if (minPrice !== undefined) price.$gte = Number(minPrice);
    if (maxPrice !== undefined) price.$lte = Number(maxPrice);
    if (Object.keys(price).length) filter.price = price;
    if (search.trim()) filter.$text = { $search: search.trim() };
    const sortMap = {
      "price-asc": { price: 1 },
      "price-desc": { price: -1 },
      popular: { totalSales: -1 },
      recent: { createdAt: -1 },
    };
    const p = Math.max(1, Number(page) || 1),
      size = Math.min(48, Math.max(1, Number(limit) || 12));
    const col = getDB().collection("products");
    const [products, total] = await Promise.all([
      col
        .find(filter)
        .sort(sortMap[sort] || sortMap.recent)
        .skip((p - 1) * size)
        .limit(size)
        .toArray(),
      col.countDocuments(filter),
    ]);
    res.json({
      products,
      total,
      page: p,
      pageSize: size,
      totalPages: Math.ceil(total / size),
    });
  } catch (e) {
    next(e);
  }
});
router.get("/:id", async (req, res, next) => {
  try {
    if (!ObjectId.isValid(req.params.id))
      return res.status(404).json({ message: "Product not found" });
    const product = await getDB()
      .collection("products")
      .findOne({
        _id: new ObjectId(req.params.id),
        status: "approved",
        isActive: true,
      });
    if (!product) return res.status(404).json({ message: "Product not found" });
    res.json({ product });
  } catch (e) {
    next(e);
  }
});
router.post("/", verifyToken, verifySeller, async (req, res, next) => {
  try {
    const {
      name,
      category,
      shortDescription,
      description,
      thumbnailUrl,
      price,
      discountPrice,
      tags,
      fileType,
      fileSize,
      privateFileKey,
    } = req.body;
    if (
      !name ||
      !category ||
      !description ||
      !privateFileKey ||
      !Number.isFinite(Number(price)) ||
      Number(price) < 0
    )
      return res
        .status(400)
        .json({ message: "Missing or invalid product fields" });
    const doc = {
      name,
      category,
      shortDescription,
      description,
      thumbnailUrl,
      price: Number(price),
      discountPrice: discountPrice == null ? null : Number(discountPrice),
      tags: Array.isArray(tags) ? tags : [],
      fileType,
      fileSize,
      privateFileKey,
      sellerId: req.user.id,
      sellerName: req.user.name,
      status: "pending",
      isActive: true,
      totalSales: 0,
      averageRating: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const r = await getDB().collection("products").insertOne(doc);
    res
      .status(201)
      .json({
        message: "Product submitted for review",
        productId: r.insertedId,
      });
  } catch (e) {
    next(e);
  }
});
export default router;
