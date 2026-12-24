import { Router } from "express";
import { db, toId } from "../db.js";
import { allow } from "../auth.js";

const router = Router();
const categories = db.collection("categories");
const clean = (b) => ({ name: String(b?.name || "").trim(), description: String(b?.description || "").trim(), image: String(b?.image || "") });
const valid = (c) => c.name && c.description && c.image;

router.get("/", async (req, res) => res.json(await categories.find().toArray()));

router.post("/", allow("admin"), async (req, res) => {
  const data = clean(req.body);
  if (!valid(data)) return res.status(400).json({ message: "All fields are required" });
  const result = await categories.insertOne(data);
  res.status(201).json({ ...data, _id: result.insertedId });
});

router.put("/:id", allow("admin"), async (req, res) => {
  const data = clean(req.body);
  if (!valid(data)) return res.status(400).json({ message: "All fields are required" });
  const old = await categories.findOneAndUpdate({ _id: toId(req.params.id) }, { $set: data });
  if (!old) return res.status(404).json({ message: "Not found" });
  await db.collection("packages").updateMany({ category: old.name }, { $set: { category: data.name } });
  res.json({ message: "Updated" });
});

router.delete("/:id", allow("admin"), async (req, res) => {
  const category = await categories.findOne({ _id: toId(req.params.id) });
  if (!category) return res.status(404).json({ message: "Not found" });
  if (await db.collection("packages").findOne({ category: category.name, isDeleted: false }))
    return res.status(409).json({ message: "Category is in use" });
  await categories.deleteOne({ _id: category._id });
  res.json({ message: "Deleted" });
});

export default router;
