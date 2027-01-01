
import "dotenv/config";
import { connectDB, getDB } from "../src/config/db.js";

async function createAdmin() {
  try {
    console.log("Connecting to MongoDB...");

    await connectDB();

    const email = process.env.ADMIN_EMAIL
      ?.trim()
      .toLowerCase();

    if (!email) {
      throw new Error("ADMIN_EMAIL is required in .env");
    }

    const db = getDB();

    console.log("--------------------------------");
    console.log("Connected Database:", db.databaseName);
    console.log("Admin Email:", email);
    console.log("--------------------------------");

    // Find existing user
    const user = await db.collection("user").findOne({
      email: {
        $regex: `^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        $options: "i",
      },
    });

    // If user does not exist
    if (!user) {
      console.log("User not found.");

      const users = await db
        .collection("user")
        .find(
          {},
          {
            projection: {
              email: 1,
              name: 1,
              role: 1,
            },
          }
        )
        .toArray();

      console.log("Registered Users:", users);

      throw new Error(
        `User ${email} not found. Register through the app first.`
      );
    }

    console.log("Existing User:", {
      email: user.email,
      name: user.name,
      role: user.role,
    });

    // Promote user to admin
    const result = await db.collection("user").updateOne(
      { _id: user._id },
      {
        $set: {
          role: "admin",
          status: "active",
        },
      }
    );

    // Verify updated user
    const updatedUser = await db.collection("user").findOne(
      { _id: user._id },
      {
        projection: {
          email: 1,
          name: 1,
          role: 1,
          status: 1,
        },
      }
    );

    console.log("--------------------------------");
    console.log("DATABASE VERIFICATION");
    console.log("Database:", db.databaseName);
    console.log("Matched Documents:", result.matchedCount);
    console.log("Modified Documents:", result.modifiedCount);
    console.log("Updated User:", updatedUser);
    console.log("--------------------------------");

    if (updatedUser?.role !== "admin") {
      throw new Error("Admin role verification failed.");
    }

    console.log(
      `SUCCESS: ${email} promoted to admin.`
    );
  } catch (error) {
    console.error("ADMIN SETUP FAILED:", error);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
}

createAdmin();
