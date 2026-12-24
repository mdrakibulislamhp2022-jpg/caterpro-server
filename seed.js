import "dotenv/config";

const { db } = await import("./db.js");
const email = process.argv[2];
const user = await db.collection("user").updateOne({ email }, { $set: { role: "admin" } });
console.log(user.matchedCount ? "Admin ready" : "User not found");

for (const type of ["Wedding", "Corporate", "Birthday", "Outdoor", "Family Gathering"]) {
  const name = `${type} Catering`;
  await db.collection("categories").updateOne(
    { name },
    { $setOnInsert: { name, description: `Food and service for ${type.toLowerCase()} events`, image: "https://images.unsplash.com/photo-1555244162-803834f70033?w=800" } },
    { upsert: true }
  );
}
console.log("Categories ready");
process.exit();
