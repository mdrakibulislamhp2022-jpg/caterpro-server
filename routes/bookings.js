import { Router } from "express";
import { db, toId } from "../db.js";
import { allow } from "../auth.js";

const router = Router();
const bookings = db.collection("bookings");
const rules = {
  cancelled: ["customer", "pending"],
  confirmed: ["manager", "pending"],
  rejected: ["manager", "pending"],
  preparation: ["manager", "confirmed"],
  in_progress: ["manager", "preparation"],
  completed: ["manager", "in_progress"],
};
const owner = (user) => user.role === "admin" ? {} : { [`${user.role}Id`]: user.id };

router.post("/", allow("customer"), async (req, res) => {
  const b = req.body ?? {};
  const pack = await db.collection("packages").findOne({ _id: toId(b.packageId), isActive: true, isDeleted: false, available: true });
  if (!pack) return res.status(404).json({ message: "Package is not available" });
  const guests = Number(b.guests);
  const eventDate = new Date(b.eventDate);
  const text = (v) => String(v || "").trim();
  if (!Number.isInteger(guests) || guests < pack.minGuests)
    return res.status(400).json({ message: `Minimum ${pack.minGuests} guests required` });
  if (!(eventDate > new Date())) return res.status(400).json({ message: "Choose a future date" });
  if (!text(b.eventType) || !text(b.location) || !text(b.phone))
    return res.status(400).json({ message: "Fill in all required fields" });
  await bookings.insertOne({
    customerId: req.user.id, customerName: req.user.name, managerId: pack.managerId,
    packageId: b.packageId, packageName: pack.name, price: pack.price, menu: pack.menu,
    guests, total: pack.price * guests, eventDate, eventType: text(b.eventType),
    location: text(b.location), phone: text(b.phone), requirements: text(b.requirements),
    status: "pending", paymentStatus: "pending", createdAt: new Date(),
  });
  res.status(201).json({ message: "Booking submitted" });
});

router.get("/", allow("customer", "manager", "admin"), async (req, res) =>
  res.json(await bookings.find(owner(req.user)).sort({ createdAt: -1 }).toArray()));

router.patch("/:id/status", allow("customer", "manager"), async (req, res) => {
  const status = String(req.body?.status);
  const [role, from] = Object.hasOwn(rules, status) ? rules[status] : [];
  if (role !== req.user.role) return res.status(403).json({ message: "Not allowed" });
  const result = await bookings.updateOne({ _id: toId(req.params.id), status: from, ...owner(req.user) }, { $set: { status } });
  if (!result.matchedCount) return res.status(409).json({ message: "Booking cannot be changed" });
  res.json({ message: "Updated" });
});

router.post("/:id/issue", allow("customer"), async (req, res) => {
  const issue = String(req.body?.text || "").trim().slice(0, 300);
  if (issue.length < 5) return res.status(400).json({ message: "Describe the issue" });
  const result = await bookings.updateOne({ _id: toId(req.params.id), customerId: req.user.id }, { $set: { issue } });
  if (!result.matchedCount) return res.status(404).json({ message: "Booking not found" });
  res.json({ message: "Reported" });
});

export default router;

