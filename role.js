import "dotenv/config";

const { db } = await import("./db.js");
const [email, role] = process.argv.slice(2);
if (!["customer", "manager", "admin"].includes(role)) {
  console.log("Use: node role.js email manager");
  process.exit(1);
}
const result = await db.collection("user").updateOne({ email }, { $set: { role } });
console.log(result.matchedCount ? `${email} is now ${role}` : "User not found");
process.exit();
