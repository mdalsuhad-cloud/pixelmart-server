
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { getDB } from "./db.js";

let instance;

export function getAuth() {
  if (instance) return instance;

  const db = getDB();

  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL?.replace(/\/$/, "");
  const clientURL = process.env.CLIENT_URL?.replace(/\/$/, "");

  if (!secret || secret.length < 32) {
    throw new Error(
      "BETTER_AUTH_SECRET must be at least 32 characters long."
    );
  }

  if (!baseURL) {
    throw new Error("BETTER_AUTH_URL is missing.");
  }

  if (!clientURL) {
    throw new Error("CLIENT_URL is missing.");
  }

  const socialProviders = {};

  if (
    process.env.GOOGLE_CLIENT_ID &&
    process.env.GOOGLE_CLIENT_SECRET
  ) {
    socialProviders.google = {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    };
  }

  instance = betterAuth({
    appName: "PixelMart",

    database: mongodbAdapter(db),

    secret,

    baseURL,

    basePath: "/api/auth",

    trustedOrigins: [
      clientURL,
      "http://localhost:3000",
      "http://127.0.0.1:3000",
    ],

    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },

    socialProviders,

    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "buyer",
          input: false,
        },

        status: {
          type: "string",
          required: false,
          defaultValue: "active",
          input: false,
        },
      },
    },

    advanced: {
      defaultCookieAttributes: {
        sameSite: "none",
        secure: true,
        httpOnly: true,
      },
    },
  });

  return instance;
}
