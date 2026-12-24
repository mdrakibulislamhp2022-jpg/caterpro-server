import { Router } from "express";
import { db, toId } from "../db.js";
import { allow } from "../auth.js";

const router = Router();
const packages = db.collection("packages");

function clean(body = {}) {
  const data = {
    name: String(body.name || "").trim(),
    description: String(body.description || "").trim(),
    category: String(body.category || ""),
    image: String(body.image || ""),
    price: Number(body.price),
    minGuests: Number(body.minGuests),
    additionalInfo: String(body.additionalInfo || ""),
    available: body.available !== false,
    menu: Array.isArray(body.menu) ? body.menu.map((m) => ({
      name: String(m?.name || "").trim(),
      description: String(m?.description || "").trim(),
      category: String(m?.category || ""),
      image: String(m?.image || ""),
    })) : [],
  };
  const ok = data.name && data.description && data.category && data.image &&
    data.price > 0 && Number.isInteger(data.minGuests) && data.minGuests > 0 &&
    data.menu.length && data.menu.every((m) => m.name && m.description && m.category);
  return ok ? data : null;
}

const owned = (req) => ({
  _id: toId(req.params.id),
  isDeleted: false,
  ...(req.user.role === "manager" && { managerId: req.user.id }),
});

router.get("/", async (req, res) => {
  const { search, category, sort } = req.query;
  const filter = { isDeleted: false, isActive: true };
  if (search) filter.name = { $regex: String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  if (category) filter.category = String(category);
  const min = Number(req.query.minPrice);
  const max = Number(req.query.maxPrice);
  if (min || max) filter.price = { ...(min && { $gte: min }), ...(max && { $lte: max }) };
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 9, 1), 50);
  const order = sort === "price_asc" ? { price: 1, _id: 1 } : sort === "price_desc" ? { price: -1, _id: 1 } : { _id: -1 };
  const [items, total] = await Promise.all([
    packages.find(filter).sort(order).skip((page - 1) * limit).limit(limit).toArray(),
    packages.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
});

router.get("/mine", allow("manager"), async (req, res) =>
  res.json(await packages.find({ managerId: req.user.id, isDeleted: false }).toArray()));

router.get("/:id", async (req, res) => {
  const item = await packages.findOne({ _id: toId(req.params.id), isDeleted: false, isActive: true });
  if (!item) return res.status(404).json({ message: "Package not found" });
  res.json(item);
});

router.post("/", allow("manager"), async (req, res) => {
  const data = clean(req.body);
  if (!data || !(await db.collection("categories").findOne({ name: data.category })))
    return res.status(400).json({ message: "Invalid package data" });
  const doc = { ...data, managerId: req.user.id, managerName: req.user.name, isActive: true, isDeleted: false, createdAt: new Date() };
  const result = await packages.insertOne(doc);
  res.status(201).json({ ...doc, _id: result.insertedId });
});

router.put("/:id", allow("manager", "admin"), async (req, res) => {
  const data = clean(req.body);
  if (!data || !(await db.collection("categories").findOne({ name: data.category })))
    return res.status(400).json({ message: "Invalid package data" });
  if (req.user.role === "admin" && typeof req.body.isActive === "boolean") data.isActive = req.body.isActive;
  const result = await packages.updateOne(owned(req), { $set: data });
  if (!result.matchedCount) return res.status(404).json({ message: "Package not found" });
  res.json({ message: "Updated" });
});

router.delete("/:id", allow("manager", "admin"), async (req, res) => {
  const result = await packages.updateOne(owned(req), { $set: { isDeleted: true } });
  if (!result.matchedCount) return res.status(404).json({ message: "Package not found" });
  res.json({ message: "Deleted" });
});

export default router;
