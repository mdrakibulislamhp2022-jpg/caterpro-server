import { createRemoteJWKSet, jwtVerify } from "jose";
import { db, toId } from "./db.js";

let JWKS;

export const allow = (...roles) => async (req, res, next) => {
  let payload;
  try {
    JWKS ??= createRemoteJWKSet(new URL(`${process.env.AUTH_URL}/api/auth/jwks`));
    const token = req.headers.authorization?.split(" ")[1];
    ({ payload } = await jwtVerify(token, JWKS, { issuer: process.env.AUTH_URL, audience: process.env.AUTH_URL }));
  } catch {
    return res.status(401).json({ message: "Unauthorized" });
  }
  const user = await db.collection("user").findOne({ _id: toId(payload.sub) });
  if (!user || user.isActive === false || !roles.includes(user.role))
    return res.status(403).json({ message: "Forbidden" });
  req.user = { id: payload.sub, name: user.name, role: user.role };
  next();
};
