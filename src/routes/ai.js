import { Router } from "express";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { getDB } from "../config/db.js";
const router = Router();
router.post("/recommend", async (req, res, next) => {
  try {
    const query = String(req.body.query || "").trim();
    if (query.length < 4 || query.length > 500)
      return res
        .status(400)
        .json({ message: "Enter a query between 4 and 500 characters" });
    if (!process.env.GEMINI_API_KEY)
      return res
        .status(503)
        .json({ message: "AI recommendations are temporarily unavailable" });
    const products = await getDB()
      .collection("products")
      .find(
        { status: "approved", isActive: true },
        {
          projection: {
            name: 1,
            shortDescription: 1,
            description: 1,
            category: 1,
            tags: 1,
            price: 1,
            discountPrice: 1,
            averageRating: 1,
            totalSales: 1,
          },
        },
      )
      .sort({ totalSales: -1 })
      .limit(40)
      .toArray();
    const model = new GoogleGenerativeAI(
      process.env.GEMINI_API_KEY,
    ).getGenerativeModel({ model: "gemini-2.0-flash" });
    const prompt = `Recommend relevant items only from this product catalog. Return JSON {ids:[string],reason:string}. Never invent products or prices. User request: ${query}
Catalog: ${JSON.stringify(products.map((p) => ({ ...p, _id: String(p._id) })))}`;
    const result = await model.generateContent(prompt);
    const raw = result.response
      .text()
      .replace(/```json|```/g, "")
      .trim();
    const parsed = JSON.parse(raw);
    const ids = (parsed.ids || [])
      .filter((id) => products.some((p) => String(p._id) === id))
      .slice(0, 6);
    const matched = products.filter((p) => ids.includes(String(p._id)));
    res.json({
      products: matched,
      reason: parsed.reason || "Selected from approved marketplace listings",
    });
  } catch (e) {
    next(e);
  }
});
export default router;
