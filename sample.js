import "dotenv/config";

const { db } = await import("./db.js");
const manager = await db.collection("user").findOne({ email: "manager@caterpro.com" });
if (!manager) {
  console.log("Manager not found");
  process.exit(1);
}
const image = "https://images.unsplash.com/photo-1555244162-803834f70033?w=800";
const menu = [
  { name: "Chicken Roast", description: "Slow cooked spiced chicken", category: "Main Course", image: "" },
  { name: "Kacchi Biryani", description: "Mutton and aromatic rice", category: "Main Course", image: "" },
  { name: "Borhani", description: "Spiced yogurt drink", category: "Beverage", image: "" },
  { name: "Firni", description: "Creamy rice dessert", category: "Dessert", image: "" },
];
const samples = [
  ["Royal Wedding Feast", "Wedding Catering", 750, 100],
  ["Office Lunch Box", "Corporate Catering", 350, 30],
  ["Birthday Party Treat", "Birthday Catering", 450, 40],
];
for (const [name, category, price, minGuests] of samples) {
  await db.collection("packages").updateOne(
    { name, managerId: String(manager._id) },
    { $setOnInsert: { description: `${name} with a complete menu and service`, category, image, price, minGuests, menu, additionalInfo: "Serving staff included", available: true, managerName: manager.name, isActive: true, isDeleted: false, createdAt: new Date() } },
    { upsert: true }
  );
}
console.log("Sample packages ready");
process.exit();
