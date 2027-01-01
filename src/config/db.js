
    import dns from "node:dns";
    import { MongoClient } from "mongodb";

    // Use public DNS resolvers for MongoDB SRV lookups.
    dns.setServers(["8.8.8.8", "1.1.1.1"]);

    let client;
    let database;

    export async function connectDB() {
      if (database) return database;

      const uri = process.env.MONGODB_URI;

      if (!uri) {
        throw new Error("MONGODB_URI is required");
      }

      client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 15000,
        connectTimeoutMS: 15000,
      });

      try {
        await client.connect();

        database = client.db(process.env.DB_NAME || "pixelmart");

        await createIndexes(database);

        console.log("MongoDB connected successfully");

        return database;
      } catch (error) {
        await client.close().catch(() => {});
        client = undefined;
        database = undefined;

        throw error;
      }
    }

    export function getDB() {
      if (!database) {
        throw new Error("Database has not been connected");
      }

      return database;
    }

    async function createIndexes(db) {
      await Promise.all([
        db.collection("products").createIndex({
          status: 1,
          category: 1,
          createdAt: -1,
        }),

        db.collection("products").createIndex({
          sellerId: 1,
          status: 1,
        }),

        db.collection("products").createIndex({
          totalSales: -1,
        }),

        db.collection("products").createIndex({
          name: "text",
          description: "text",
          tags: "text",
        }),

        db.collection("orders").createIndex({
          buyerId: 1,
          createdAt: -1,
        }),

        db.collection("orders").createIndex({
          "items.sellerId": 1,
          paymentStatus: 1,
        }),

        db.collection("reviews").createIndex(
          { productId: 1, buyerId: 1 },
          { unique: true }
        ),

        db.collection("sellerApplications").createIndex({
          userId: 1,
          status: 1,
        }),

        db.collection("payments").createIndex(
          { transactionId: 1 },
          { unique: true, sparse: true }
        ),
      ]);

      console.log("MongoDB indexes created successfully");
    }
