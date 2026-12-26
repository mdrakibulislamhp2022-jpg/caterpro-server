import { Router } from "express";
import { db } from "../db.js";

const router = Router();

router.post("/", async (req, res) => {
  const [name, email, message] = ["name", "email", "message"].map((k) => String(req.body?.[k] || "").trim().slice(0, 1000));
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || message.length < 10)
    return res.status(400).json({ message: "Enter your name, a valid email and at least 10 characters" });
  await db.collection("messages").insertOne({ name, email, message, createdAt: new Date() });
  res.status(201).json({ message: "Sent" });
});

export default router;
