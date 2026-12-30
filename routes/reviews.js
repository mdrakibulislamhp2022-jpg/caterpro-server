import { Router } from "express";
import { db, toId } from "../db.js";
import { allow } from "../auth.js";

const router = Router();
const reviews = db.collection("reviews");

router.get("/", async (req, res) =>
  res.json(await reviews.find({}, { projection: { customerId: 0 } }).sort({ createdAt: -1 }).limit(6).toArray()));

router.post("/:id", allow("customer"), async (req, res) => {
  const booking = await db.collection("bookings").findOne({ _id: toId(req.params.id), customerId: req.user.id, status: "completed" });
  if (!booking) return res.status(403).json({ message: "Only completed bookings can be reviewed" });
  const rating = Number(req.body?.rating);
  const comment = String(req.body?.comment || "").trim().slice(0, 300);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || comment.length < 5)
    return res.status(400).json({ message: "Give 1 to 5 stars and a short comment" });
  await reviews.updateOne(
    { bookingId: req.params.id },
    { $set: { customerId: req.user.id, customerName: req.user.name, packageName: booking.packageName, rating, comment, createdAt: new Date() } },
    { upsert: true }
  );
  res.json({ message: "Saved" });
});

export default router;
