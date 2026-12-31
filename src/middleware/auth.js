
import { fromNodeHeaders } from "better-auth/node";
import { ObjectId } from "mongodb";
import { getAuth } from "../config/auth.js";
import { getDB } from "../config/db.js";

export async function verifyToken(req, res, next) {
  try {
    const session = await getAuth().api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session?.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const db = getDB();
    const userId = String(session.user.id);

    // Check different MongoDB ID formats.
    const conditions = [
      { _id: userId },
      { id: userId },
    ];

    if (ObjectId.isValid(userId)) {
      conditions.push({
        _id: new ObjectId(userId),
      });
    }

    let user = await db.collection("user").findOne({
      $or: conditions,
    });

    // Fallback: find the authenticated user by email.
    if (!user && session.user.email) {
      user = await db.collection("user").findOne({
        email: session.user.email,
      });
    }

    if (!user) {
      console.error("User lookup failed:", {
        userId,
        database: db.databaseName,
        collection: "user",
      });

      return res.status(404).json({
        success: false,
        message: "User account not found",
      });
    }

    if (user.status === "blocked") {
      return res.status(403).json({
        success: false,
        message: "Account is blocked",
      });
    }

    req.user = {
      id: userId,
      email: session.user.email,
      name: session.user.name,
      role: user.role || session.user.role || "buyer",
    };

    return next();

  } catch (error) {
    console.error("Authentication middleware error:", error);

    return res.status(401).json({
      success: false,
      message: "Invalid or expired session",
    });
  }
}

export const allowRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Insufficient permissions",
      });
    }

    return next();
  };
};

export const verifyAdmin = allowRoles("admin");
export const verifySeller = allowRoles("seller");
export const verifyBuyer = allowRoles("buyer");
