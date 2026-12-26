import "dotenv/config";
import express from "express";
import cors from "cors";

const { default: categories } = await import("./routes/categories.js");
const { default: packages } = await import("./routes/packages.js");

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/api/health", (req, res) => res.json({ ok: true, app: "CaterPro" }));
app.get("/api/dbcheck", async (req, res) => { try { const { db } = await import("./db.js"); await db.command({ ping: 1 }); res.json({ db: "connected" }); } catch (e) { res.json({ name: e.name, message: e.message.replace(/\/\/[^@\s]+@/g, "//***@") }); } });
app.use("/api/categories", categories);
app.use("/api/packages", packages);
app.use("/api/contact", (await import("./routes/contact.js")).default);
app.use("/api/chat", (await import("./routes/chat.js")).default);
app.use("/api/admin", (await import("./routes/admin.js")).default);
app.use("/api/payments", (await import("./routes/payments.js")).default);
app.use("/api/bookings", (await import("./routes/bookings.js")).default);
app.use((req, res) => res.status(404).json({ message: "Route not found" }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ message: err.status ? err.message : "Server error" });
});

const port = process.env.PORT || 5000;
app.listen(port, () => console.log(`Server running on port ${port}`));






export default app;

