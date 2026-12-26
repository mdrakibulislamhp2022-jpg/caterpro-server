import { Router } from "express";
import { db } from "../db.js";

const router = Router();
const hits = new Map();

router.post("/", async (req, res) => {
  const now = Date.now();
  const recent = (hits.get(req.ip) || []).filter((t) => now - t < 60000);
  if (recent.length >= 10) return res.status(429).json({ message: "Too many messages. Wait a minute." });
  hits.set(req.ip, [...recent, now]);

  const contents = (Array.isArray(req.body?.messages) ? req.body.messages : []).slice(-9)
    .map((m) => ({ role: m?.role === "model" ? "model" : "user", parts: [{ text: String(m?.text || "").slice(0, 500) }] }));
  if (!contents.length) return res.status(400).json({ message: "Write a message" });

  const packages = await db.collection("packages")
    .find({ isActive: true, isDeleted: false, available: true }, { projection: { _id: 0, name: 1, category: 1, price: 1, minGuests: 1, description: 1, "menu.name": 1, "menu.category": 1 } })
    .limit(50).toArray();

  const rules = `You are CaterPro Assistant. Recommend only packages from the data below. Never invent packages, prices or availability. Total = price per person x guests, and guests must meet minGuests. If nothing fits the budget, say so. Booking: open a package, submit a request, the manager accepts or rejects it, and you pay the full amount online only after the event is completed. Reply briefly in the user's language, in plain text. Package data (prices in BDT): ${JSON.stringify(packages)}`;

  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: rules }] }, contents }),
  });
  const data = await response.json();
  const reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("");
  if (!reply) {
    console.error("Gemini:", response.status, data.error?.message);
    return res.status(502).json({ message: "Assistant is unavailable right now" });
  }
  res.json({ reply });
});

export default router;
