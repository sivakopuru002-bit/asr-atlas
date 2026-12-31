import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../src/models/User.js";
import Work from "../src/models/Work.js";
import Assignment from "../src/models/Assignment.js";

async function run() {
  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/asr_atlas");

  const demoPassword = process.env.DEMO_EA_PASSWORD || "ChangeMe123!";
  const passwordHash = await bcrypt.hash(demoPassword, 12);
  await User.findOneAndUpdate(
    { employeeId: "DEMO-EA-001" },
    {
      $set: {
        name: "DEMO Engineering Assistant",
        employeeId: "DEMO-EA-001",
        passwordHash,
        role: "engineering_assistant",
        assignedMandals: [],
        active: true
      }
    },
    { upsert: true, new: true, runValidators: true }
  );

  await User.findOneAndUpdate(
    { employeeId: "DEMO-OFFICER-001" },
    {
      $set: {
        name: "DEMO Reviewing Officer",
        employeeId: "DEMO-OFFICER-001",
        passwordHash,
        role: "aee",
        assignedMandals: [],
        active: true
      }
    },
    { upsert: true, new: true, runValidators: true }
  );

  const demoWorks = await Work.find({ isTestData: true }).select("_id workId").lean();
  await Assignment.deleteMany({ workId: /^TEST-ASR-/, officerName: "DEMO Engineering Assistant" });
  if (demoWorks.length) {
    await Assignment.insertMany(demoWorks.map((work) => ({
      work: work._id,
      workId: work.workId,
      officerName: "DEMO Engineering Assistant",
      designation: "Engineering Assistant",
      role: "Engineering Assistant",
      assignedFrom: new Date(),
      active: true,
      responsibility: "DEMO DATA - field monitoring assignment"
    })));
  }

  console.log("Seeded demo-only Module 3 accounts.");
  console.log("DEMO-EA-001 / the configured DEMO_EA_PASSWORD");
  console.log("DEMO-OFFICER-001 / the configured DEMO_EA_PASSWORD");
  console.log("No official employee credentials or official field reports were created.");
  await mongoose.disconnect();
}

run().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
