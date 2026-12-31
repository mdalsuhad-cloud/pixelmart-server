
import { Router } from "express";
import { getDB } from "../config/db.js";
import {
  verifyToken,
  allowRoles,
  verifyAdmin,
} from "../middleware/auth.js";
import { ObjectId } from "mongodb";

const router = Router();

// BUYER: APPLY FOR SELLER
router.post(
  "/apply",
  verifyToken,
  allowRoles("buyer"),
  async (req, res, next) => {
    try {
      const { storeName, description, contactEmail } = req.body;

      if (!storeName || !description || !contactEmail) {
        return res.status(400).json({
          message: "All application fields are required",
        });
      }

      const db = getDB();
      const col = db.collection("sellerApplications");

      const existing = await col.findOne({
        userId: req.user.id,
        status: "pending",
      });

      if (existing) {
        return res.status(409).json({
          message: "You already have a pending application",
        });
      }

      await col.insertOne({
        userId: req.user.id,
        storeName,
        description,
        contactEmail,
        status: "pending",
        createdAt: new Date(),
      });

      return res.status(201).json({
        success: true,
        message: "Seller application submitted",
      });
    } catch (error) {
      next(error);
    }
  }
);

// ADMIN: VIEW APPLICATIONS
router.get(
  "/applications",
  verifyToken,
  verifyAdmin,
  async (req, res, next) => {
    try {
      const applications = await getDB()
        .collection("sellerApplications")
        .find()
        .sort({ createdAt: -1 })
        .toArray();

      return res.json({
        success: true,
        applications,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ADMIN: APPROVE OR REJECT APPLICATION
router.patch(
  "/applications/:id",
  verifyToken,
  verifyAdmin,
  async (req, res, next) => {
    try {
      const { decision, reason = "" } = req.body;

      if (!["approved", "rejected"].includes(decision)) {
        return res.status(400).json({
          message: "Invalid decision",
        });
      }

      if (!ObjectId.isValid(req.params.id)) {
        return res.status(400).json({
          message: "Invalid application ID",
        });
      }

      const db = getDB();
      const applications = db.collection("sellerApplications");

      const application = await applications.findOne({
        _id: new ObjectId(req.params.id),
        status: "pending",
      });

      if (!application) {
        return res.status(404).json({
          message: "Pending application not found",
        });
      }

      const updateResult = await applications.updateOne(
        {
          _id: application._id,
          status: "pending",
        },
        {
          $set: {
            status: decision,
            reason,
            reviewedAt: new Date(),
            reviewedBy: req.user.id,
          },
        }
      );

      if (updateResult.modifiedCount !== 1) {
        return res.status(409).json({
          message: "Application was already processed",
        });
      }

      // Promote user after approval
      if (decision === "approved") {
        const user = await db.collection("user").findOne({
          _id: application.userId,
        });

        if (!user) {
          return res.status(404).json({
            message: "Applicant user not found",
          });
        }

        await db.collection("user").updateOne(
          { _id: user._id },
          {
            $set: {
              role: "seller",
            },
          }
        );
      }

      return res.json({
        success: true,
        message: `Application ${decision}`,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
