import { Router } from "express";
import { db, toId } from "../db.js";
import { allow } from "../auth.js";

const router = Router();
const users = db.collection("user");
const bookings = db.collection("bookings");
router.use(allow("admin"));

router.get("/stats", async (req, res) => {
  const group = (key) => [{ $group: { _id: key, count: { $sum: 1 } } }];
  const paid = { $match: { status: "paid", needsRefund: { $ne: true } } };
  const [customers, managers, packages, total, completed, awaiting, statuses, popular, monthly, perManager] = await Promise.all([
    users.countDocuments({ role: "customer" }),
    users.countDocuments({ role: "manager" }),
    db.collection("packages").countDocuments({ isDeleted: false }),
    bookings.countDocuments(),
    bookings.countDocuments({ status: "completed" }),
    bookings.countDocuments({ status: "completed", paymentStatus: { $ne: "paid" } }),
    bookings.aggregate(group("$status")).toArray(),
    bookings.aggregate([...group("$packageName"), { $sort: { count: -1 } }, { $limit: 5 }]).toArray(),
    db.collection("payments").aggregate([paid, { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$paidAt" } }, amount: { $sum: "$amount" } } }, { $sort: { _id: 1 } }]).toArray(),
    bookings.aggregate([...group("$managerId"), { $lookup: { from: "user", let: { id: "$_id" }, pipeline: [{ $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$id"] } } }], as: "m" } }, { $project: { count: 1, name: { $first: "$m.name" } } }]).toArray(),
  ]);
  const revenue = monthly.reduce((sum, m) => sum + m.amount, 0);
  res.json({ cards: { Customers: customers, Managers: managers, Packages: packages, Bookings: total, "Completed events": completed, "Awaiting payment": awaiting, "Revenue (BDT)": revenue }, statuses, popular, monthly, perManager });
});

router.get("/users", async (req, res) => {
  const filter = { role: String(req.query.role || "customer") };
  if (req.query.search) {
    const regex = { $regex: String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    filter.$or = [{ name: regex }, { email: regex }];
  }
  res.json(await users.find(filter).toArray());
});

router.patch("/users/:id", async (req, res) => {
  const { role, isActive } = req.body ?? {};
  if (req.params.id === req.user.id) return res.status(400).json({ message: "You cannot change your own account" });
  const data = {};
  if (["customer", "manager", "admin"].includes(role)) data.role = role;
  if (typeof isActive === "boolean") data.isActive = isActive;
  if (!Object.keys(data).length) return res.status(400).json({ message: "Nothing to update" });
  await users.updateOne({ _id: toId(req.params.id) }, { $set: data });
  if (data.isActive === false) await db.collection("packages").updateMany({ managerId: req.params.id }, { $set: { available: false } });
  res.json({ message: "Updated" });
});

router.get("/packages", async (req, res) =>
  res.json(await db.collection("packages").find({ isDeleted: false }).sort({ createdAt: -1 }).toArray()));

router.patch("/packages/:id", async (req, res) => {
  await db.collection("packages").updateOne({ _id: toId(req.params.id) }, { $set: { isActive: req.body?.isActive === true } });
  res.json({ message: "Updated" });
});

export default router;

