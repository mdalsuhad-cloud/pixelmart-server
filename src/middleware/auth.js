
import { fromNodeHeaders } from "better-auth/node";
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

    // Better Auth user ID is stored as a string in the user collection.
    const user = await db.collection("user").findOne({
      _id: session.user.id,
    });

    if (!user) {
      return res.status(401).json({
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
      id: session.user.id,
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
