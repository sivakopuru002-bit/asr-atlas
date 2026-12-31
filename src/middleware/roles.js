export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const role = String(req.header("x-user-role") || "viewer").toLowerCase();
    req.userRole = role;

    if (!["viewer", "engineer", "admin"].includes(role)) {
      return res.status(403).json({ message: "Invalid user role" });
    }
    if (!allowedRoles.includes(role)) {
      return res.status(403).json({
        message: `This action requires one of: ${allowedRoles.join(", ")}`
      });
    }
    next();
  };
}
