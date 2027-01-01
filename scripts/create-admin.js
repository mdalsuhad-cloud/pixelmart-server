
import "dotenv/config";
import { connectDB, getDB } from "../src/config/db.js";

async function createAdmin() {
  try {
    await connectDB();

    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();

    if (!email) {
      throw new Error("ADMIN_EMAIL is required in .env");
    }

    const db = getDB();
    console.log("Connected Database:", db.databaseName);

    const user = await db.collection("user").findOne({
      email: { $regex: `^${email}$`, $options: "i" },
    });

    if (!user) {
      console.log("Registered users:");

      const users = await db.collection("user")
        .find({}, { projection: { email: 1, name: 1 } })
        .toArray();

      console.log(users);

      throw new Error(
        `User ${email} not found. Register through the app first.`
      );
    }

    await db.collection("user").updateOne(
      { _id: user._id },
      {
        $set: {
          role: "admin",
          status: "active",
        },
      }
    );

    console.log(`SUCCESS: ${email} promoted to admin.`);
  } catch (error) {
    console.error("ADMIN SETUP FAILED:", error.message);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
}

createAdmin();
