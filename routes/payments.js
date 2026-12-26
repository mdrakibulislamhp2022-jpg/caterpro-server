import { Router } from "express";
import { randomUUID } from "node:crypto";
import { db, toId } from "../db.js";
import { allow } from "../auth.js";

const router = Router();
const bookings = db.collection("bookings");
const payments = db.collection("payments");
const host = "https://sandbox.sslcommerz.com";
const keys = () => ({ store_id: process.env.SSL_STORE_ID, store_passwd: process.env.SSL_STORE_PASSWORD });

router.post("/init/:id", allow("customer"), async (req, res) => {
  const booking = await bookings.findOne({ _id: toId(req.params.id), customerId: req.user.id, status: "completed", paymentStatus: { $ne: "paid" } });
  if (!booking) return res.status(409).json({ message: "Payment is not available" });
  const user = await db.collection("user").findOne({ _id: toId(req.user.id) });
  const tranId = "CP-" + randomUUID().replaceAll("-", "").slice(0, 24);
  await payments.insertOne({
    tranId, bookingId: req.params.id, customerId: booking.customerId, customerName: booking.customerName,
    managerId: booking.managerId, packageName: booking.packageName, amount: booking.total, status: "pending", createdAt: new Date(),
  });
  const back = `${process.env.SERVER_URL}/api/payments`;
  const response = await fetch(`${host}/gwprocess/v4/api.php`, {
    method: "POST",
    body: new URLSearchParams({
      ...keys(), total_amount: booking.total, currency: "BDT", tran_id: tranId,
      success_url: `${back}/success`, fail_url: `${back}/fail`, cancel_url: `${back}/fail`, ipn_url: `${back}/ipn`,
      cus_name: user.name, cus_email: user.email, cus_phone: booking.phone, cus_add1: booking.location,
      cus_city: "Dhaka", cus_country: "Bangladesh", shipping_method: "NO",
      product_name: booking.packageName, product_category: "Catering", product_profile: "general",
    }),
  });
  const data = await response.json();
  if (data.status !== "SUCCESS") {
    await payments.updateOne({ tranId }, { $set: { status: "failed" } });
    return res.status(502).json({ message: data.failedreason || "Gateway error" });
  }
  res.json({ url: data.GatewayPageURL });
});

async function verify({ tran_id, val_id } = {}) {
  const tx = await payments.findOne({ tranId: String(tran_id) });
  if (!tx || !val_id) return false;
  if (tx.status === "paid") return true;
  const query = new URLSearchParams({ ...keys(), val_id, format: "json" });
  const data = await (await fetch(`${host}/validator/api/validationserverAPI.php?${query}`)).json();
  const valid = ["VALID", "VALIDATED"].includes(data.status) && data.tran_id === tx.tranId &&
    data.currency_type === "BDT" && Number(data.amount) === tx.amount;
  if (!valid) return false;
  const filter = { _id: toId(tx.bookingId) };
  await bookings.updateOne({ ...filter, paymentStatus: { $ne: "paid" } }, { $set: { paymentStatus: "paid", paidTranId: tx.tranId } });
  const booking = await bookings.findOne(filter);
  await payments.updateOne({ _id: tx._id }, { $set: { status: "paid", method: data.card_type, paidAt: new Date(), needsRefund: booking.paidTranId !== tx.tranId } });
  return true;
}

const page = (result) => `${process.env.CLIENT_URL}/dashboard/customer/payments?payment=${result}`;

router.post("/success", async (req, res) => res.redirect(303, page((await verify(req.body)) ? "success" : "failed")));
router.post("/ipn", async (req, res) => res.sendStatus((await verify(req.body)) ? 200 : 400));
router.post("/fail", async (req, res) => {
  await payments.updateOne({ tranId: String(req.body?.tran_id), status: "pending" }, { $set: { status: "failed" } });
  res.redirect(303, page("failed"));
});

router.get("/", allow("customer", "manager", "admin"), async (req, res) => {
  const filter = req.user.role === "admin" ? {} : { [`${req.user.role}Id`]: req.user.id };
  res.json(await payments.find(filter).sort({ createdAt: -1 }).toArray());
});

export default router;
