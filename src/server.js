import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { connectDB } from "./config/db.js";
import habitationRoutes from "./routes/habitationRoutes.js";
import workRoutes from "./routes/workRoutes.js";
import layerRoutes from "./routes/layerRoutes.js";
import fieldRoutes from "./routes/fieldRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import evidenceRoutes from "./routes/evidenceRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL || "http://localhost:5173" }));
app.use(express.json({ limit: "1mb" }));
app.use(morgan("dev"));
app.use("/geojson", express.static("public/geojson", {
  immutable: true,
  maxAge: "1h"
}));

app.get("/api/health", (req, res) => res.json({ status: "ok" }));
app.use("/api", habitationRoutes);
app.use("/api", workRoutes);
app.use("/api", layerRoutes);
app.use("/api", fieldRoutes);
app.use("/api", aiRoutes);
app.use("/api", evidenceRoutes);
app.use("/api", adminRoutes);

app.use((req, res) => res.status(404).json({ message: "API route not found" }));
app.use((error, req, res, next) => {
  console.error(error);
  res.status(error.status || 500).json({
    message: error.message || "Internal server error"
  });
});

const port = Number(process.env.PORT) || 5000;
connectDB(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/asr_atlas")
  .then(() => app.listen(port, () => console.log(`ASR ATLAS API listening on port ${port}`)))
  .catch((error) => {
    console.error("MongoDB connection failed:", error);
    process.exit(1);
  });
