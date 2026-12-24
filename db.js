import { MongoClient, ObjectId } from "mongodb";

const client = new MongoClient(process.env.MONGODB_URI);
export const db = client.db("caterpro");

export function toId(id) {
  if (!ObjectId.isValid(id)) throw Object.assign(new Error("Invalid id"), { status: 400 });
  return new ObjectId(id);
}
