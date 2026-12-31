import jwt from "jsonwebtoken";
import User from "../models/User.js";

export function requireAuth(req, res, next) {
  const header = req.header("authorization");
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Authentication required" });
  }

  try {
    const payload = jwt.verify(
      header.slice(7),
      process.env.JWT_SECRET || "development-only-change-this-secret"
    );
    req.auth = payload;
    next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired session" });
  }
}

export function requireRoles(...roles) {
  return async (req, res, next) => {
    try {
      const user = await User.findById(req.auth.userId).lean();
      if (!user || !user.active) {
        return res.status(401).json({ message: "User account is unavailable" });
      }
      if (!roles.includes(user.role)) {
        return res.status(403).json({ message: "Insufficient role access" });
      }
      req.currentUser = user;
      next();
    } catch (error) {
      next(error);
    }
  };
}
