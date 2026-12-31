
import { Router } from "express";
import { getDB } from "../config/db.js";
import { verifyToken } from "../middleware/auth.js";

const router = Router();

router.get("/:role", verifyToken, async (req, res, next) => {
  try {
    const requestedRole = req.params.role;
    const user = req.user;

    // Validate user
    if (!user || !user.id) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // Validate role
    const allowedRoles = ["buyer", "seller", "admin"];

    if (!allowedRoles.includes(requestedRole)) {
      return res.status(400).json({
        success: false,
        message: "Invalid dashboard role",
      });
    }

    if (requestedRole !== user.role) {
      return res.status(403).json({
        success: false,
        message: "Dashboard role mismatch",
      });
    }

    const db = getDB();
    const id = user.id;

    let stats = {};

    // BUYER DASHBOARD
    if (user.role === "buyer") {
      const [orders, reviews] = await Promise.all([
        db.collection("orders")
          .find({
            buyerId: id,
            paymentStatus: "paid",
          })
          .toArray(),

        db.collection("reviews").countDocuments({
          buyerId: id,
        }),
      ]);

      stats = {
        "Total purchases": orders.length,

        "Total spent": orders.reduce(
          (sum, order) => sum + Number(order.totalAmount || 0),
          0
        ),

        "Downloadable products": orders.reduce(
          (sum, order) => sum + (order.items?.length || 0),
          0
        ),

        "Total reviews": reviews,
      };
    }

    // SELLER DASHBOARD
    else if (user.role === "seller") {
      const [products, sales] = await Promise.all([
        db.collection("products")
          .find({
            sellerId: id,
          })
          .toArray(),

        db.collection("orders")
          .aggregate([
            {
              $match: {
                paymentStatus: "paid",
              },
            },
            {
              $unwind: "$items",
            },
            {
              $match: {
                "items.sellerId": id,
              },
            },
            {
              $group: {
                _id: null,
                gross: {
                  $sum: "$items.unitPrice",
                },
                sales: {
                  $sum: 1,
                },
              },
            },
          ])
          .toArray(),
      ]);

      const sellerSales = sales[0] || {
        gross: 0,
        sales: 0,
      };

      stats = {
        "Total products": products.length,

        "Approved products": products.filter(
          (product) => product.status === "approved"
        ).length,

        "Pending products": products.filter(
          (product) => product.status === "pending"
        ).length,

        "Rejected products": products.filter(
          (product) => product.status === "rejected"
        ).length,

        "Total sales": sellerSales.sales,

        "Gross sales": sellerSales.gross,

        "Estimated earnings": Math.round(
          sellerSales.gross * 0.9 * 100
        ) / 100,
      };
    }

    // ADMIN DASHBOARD
    else if (user.role === "admin") {
      const [
        users,
        products,
        orders,
        revenue,
        pendingApprovals,
      ] = await Promise.all([
        db.collection("user").countDocuments(),

        db.collection("products").countDocuments(),

        db.collection("orders").countDocuments(),

        db.collection("orders")
          .aggregate([
            {
              $match: {
                paymentStatus: "paid",
              },
            },
            {
              $group: {
                _id: null,
                total: {
                  $sum: "$totalAmount",
                },
              },
            },
          ])
          .toArray(),

        db.collection("products").countDocuments({
          status: "pending",
        }),
      ]);

      stats = {
        "Total users": users,
        "Total products": products,
        "Total orders": orders,

        "Verified gross revenue":
          revenue[0]?.total || 0,

        "Pending approvals": pendingApprovals,
      };
    }

    return res.status(200).json({
      success: true,
      role: user.role,
      stats,
    });

  } catch (error) {
    next(error);
  }
});

export default router;
