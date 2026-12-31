import { Router } from "express";
import { ObjectId } from "mongodb";
import SSLCommerzPayment from "sslcommerz-lts";
import { getDB } from "../config/db.js";
import { verifyToken, verifyBuyer } from "../middleware/auth.js";
const router = Router();
const ssl = new SSLCommerzPayment(
  process.env.SSLCOMMERZ_STORE_ID,
  process.env.SSLCOMMERZ_STORE_PASSWORD,
  process.env.SSLCOMMERZ_IS_LIVE === "true",
);
router.post("/initiate", verifyToken, verifyBuyer, async (req, res, next) => {
  try {
    const { orderId } = req.body;
    if (!ObjectId.isValid(orderId))
      return res.status(400).json({ message: "Invalid order" });
    const order = await getDB()
      .collection("orders")
      .findOne({
        _id: new ObjectId(orderId),
        buyerId: req.user.id,
        paymentStatus: "pending",
      });
    if (!order)
      return res.status(404).json({ message: "Pending order not found" });
    const tranId = `PM-${order._id}-${Date.now()}`;
    const payload = {
      total_amount: order.totalAmount,
      currency: "BDT",
      tran_id: tranId,
      success_url: process.env.SSLCOMMERZ_SUCCESS_URL,
      fail_url: process.env.SSLCOMMERZ_FAIL_URL,
      cancel_url: process.env.SSLCOMMERZ_CANCEL_URL,
      ipn_url: `${process.env.BETTER_AUTH_URL}/api/payments/ipn`,
      shipping_method: "NO",
      product_name: "PixelMart digital products",
      product_category: "Digital Goods",
      product_profile: "non-physical-goods",
      cus_name: req.user.name || "PixelMart Buyer",
      cus_email: req.user.email,
      cus_add1: "Digital delivery",
      cus_city: "Dhaka",
      cus_postcode: "1200",
      cus_country: "Bangladesh",
      cus_phone: "01700000000",
    };
    const result = await ssl.init(payload);
    await getDB()
      .collection("payments")
      .insertOne({
        orderId: order._id,
        buyerId: req.user.id,
        transactionId: tranId,
        amount: order.totalAmount,
        status: "initiated",
        gateway: "sslcommerz",
        createdAt: new Date(),
      });
    res.json({ gatewayUrl: result.GatewayPageURL, transactionId: tranId });
  } catch (e) {
    next(e);
  }
});
async function validatePayment(data) {
  if (!data?.val_id) return false;
  const result = await ssl.validate({ val_id: data.val_id });
  return (
    ["VALID", "VALIDATED"].includes(result.status) &&
    result.tran_id === data.tran_id
  );
}
router.post("/sslcommerz/success", async (req, res, next) => {
  try {
    const valid = await validatePayment(req.body);
    if (!valid) return res.status(400).send("Payment validation failed");
    const db = getDB();
    const payment = await db
      .collection("payments")
      .findOne({ transactionId: req.body.tran_id });
    if (!payment) return res.status(404).send("Payment record not found");
    await db
      .collection("payments")
      .updateOne(
        { _id: payment._id, status: { $ne: "validated" } },
        {
          $set: {
            status: "validated",
            validationAt: new Date(),
            gatewayValidation: { status: "VALID", valId: req.body.val_id },
          },
        },
      );
    const order = await db
      .collection("orders")
      .findOne({ _id: payment.orderId });
    if (order?.paymentStatus !== "paid") {
      await db
        .collection("orders")
        .updateOne(
          { _id: payment.orderId, paymentStatus: "pending" },
          {
            $set: {
              paymentStatus: "paid",
              orderStatus: "completed",
              paidAt: new Date(),
            },
          },
        );
      for (const item of order.items)
        await db
          .collection("products")
          .updateOne({ _id: item.productId }, { $inc: { totalSales: 1 } });
    }
    res.redirect(
      `${process.env.CLIENT_URL}/payment/success?order=${payment.orderId}`,
    );
  } catch (e) {
    next(e);
  }
});
router.post("/sslcommerz/fail", async (req, res) =>
  res.redirect(`${process.env.CLIENT_URL}/payment/failed`),
);
router.post("/sslcommerz/cancel", async (req, res) =>
  res.redirect(`${process.env.CLIENT_URL}/payment/cancelled`),
);
router.post("/ipn", async (req, res, next) => {
  try {
    if (await validatePayment(req.body)) {
      const db = getDB();
      const payment = await db
        .collection("payments")
        .findOne({ transactionId: req.body.tran_id });
      if (payment) {
        await db
          .collection("payments")
          .updateOne(
            { _id: payment._id },
            { $set: { status: "validated", validationAt: new Date() } },
          );
        await db
          .collection("orders")
          .updateOne(
            { _id: payment.orderId, paymentStatus: "pending" },
            {
              $set: {
                paymentStatus: "paid",
                orderStatus: "completed",
                paidAt: new Date(),
              },
            },
          );
      }
    }
    res.sendStatus(200);
  } catch (e) {
    next(e);
  }
});
export default router;
