
import "dotenv/config";
import { connectDB, getDB } from "../src/config/db.js";

async function checkUsers() {
  try {
    console.log("Connecting to MongoDB...");

    await connectDB();

    const db = getDB();

    console.log("\n========== DATABASE INFO ==========");
    console.log("Database Name:", db.databaseName);

    // Show all collections
    const collections = await db.listCollections().toArray();

    console.log("\n========== COLLECTIONS ==========");

    collections.forEach((collection) => {
      console.log(collection.name);
    });

    // Find users from Better Auth user collection
    const userCollection = db.collection("user");

    const users = await userCollection
      .find(
        {},
        {
          projection: {
            name: 1,
            email: 1,
            role: 1,
            status: 1,
          },
        }
      )
      .toArray();

    console.log("\n========== REGISTERED USERS ==========");
    console.log("Total Users:", users.length);

    if (users.length === 0) {
      console.log("No users found in the 'user' collection.");
    } else {
      console.table(
        users.map((user) => ({
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
        }))
      );
    }

    // Check admin email
    const adminEmail = process.env.ADMIN_EMAIL
      ?.trim()
      .toLowerCase();

    console.log("\n========== ADMIN CHECK ==========");
    console.log("ADMIN_EMAIL:", adminEmail || "Not configured");

    if (!adminEmail) {
      console.log("ADMIN_EMAIL is missing from .env");
      return;
    }

    const adminUser = await userCollection.findOne({
      email: {
        $regex: `^${adminEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        $options: "i",
      },
    });

    console.log(
      "ADMIN FOUND:",
      adminUser ? "YES" : "NO"
    );

    if (adminUser) {
      console.log("Admin User Name:", adminUser.name);
      console.log("Admin User Email:", adminUser.email);
      console.log("Current Role:", adminUser.role);
    } else {
      console.log(
        "Register this email through the PixelMart application first."
      );
    }

    console.log("\n========== CHECK COMPLETED ==========");
  } catch (error) {
    console.error("\nDATABASE CHECK FAILED:");
    console.error(error);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
}

checkUsers();
