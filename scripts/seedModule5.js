import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../src/models/User.js";

async function run() {
  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/asr_atlas");
  const password = process.env.DEMO_ADMIN_PASSWORD || "ChangeAdmin123!";
  const passwordHash = await bcrypt.hash(password, 12);

  const accounts = [
    {
      employeeId: "DEMO-DISTRICT-ADMIN",
      name: "DEMO District Administrator",
      role: "district_administrator"
    },
    {
      employeeId: "DEMO-DATA-ADMIN",
      name: "DEMO Data Administrator",
      role: "data_administrator"
    }
  ];

  for (const account of accounts) {
    await User.findOneAndUpdate(
      { employeeId: account.employeeId },
      {
        $set: {
          name: account.name,
          employeeId: account.employeeId,
          passwordHash,
          role: account.role,
          assignedMandals: [],
          active: true
        }
      },
      { upsert: true, runValidators: true }
    );
  }

  console.log("Seeded demo-only Module 5 accounts.");
  console.log("DEMO-DISTRICT-ADMIN / DEMO_ADMIN_PASSWORD");
  console.log("DEMO-DATA-ADMIN / DEMO_ADMIN_PASSWORD");
  console.log("No official administrator accounts or official records were created.");
  await mongoose.disconnect();
}

run().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
