import "dotenv/config";
import mongoose from "mongoose";
import Habitation from "../src/models/Habitation.js";
import Work from "../src/models/Work.js";
import Bill from "../src/models/Bill.js";
import Assignment from "../src/models/Assignment.js";

async function run() {
  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/asr_atlas");

  await Promise.all([
    Work.syncIndexes(),
    Bill.syncIndexes(),
    Assignment.syncIndexes()
  ]);

  const mandalNames = await Habitation.distinct("mandal", {
    hasValidCoordinates: true
  });

  const found = [];

  for (const mandal of mandalNames.sort((a, b) => a.localeCompare(b))) {
    const habitation = await Habitation.findOne({
      mandal,
      hasValidCoordinates: true
    }).sort({ habitation: 1 }).lean();

    if (habitation) {
      found.push(habitation);
    } else {
      console.warn(`No mapped habitation found for ${mandal}`);
    }
  }

  if (found.length > 0) {
    const extraHabitation = await Habitation.findOne({
      mandal: found[0].mandal,
      _id: { $ne: found[0]._id },
      hasValidCoordinates: true
    }).sort({ habitation: 1 }).lean();

    if (extraHabitation) {
      found.push(extraHabitation);
    }
  }

  if (found.length === 0) {
    throw new Error("Run the Module 1 workbook import before seeding Module 2 test works.");
  }

  await Promise.all([
    Bill.deleteMany({ workId: /^TEST-ASR-/ }),
    Assignment.deleteMany({ workId: /^TEST-ASR-/ }),
    Work.deleteMany({ workId: /^TEST-ASR-/ })
  ]);

  const departments = ["TEST - Roads Department", "TEST - Panchayat Raj", "TEST - Tribal Welfare"];
  const assetTypes = ["Road", "Drinking Water Asset", "Community Building", "School Access"];
  const statuses = ["planned", "in_progress", "delayed", "stopped", "completed", "on_hold"];

  const works = [];
  const bills = [];
  const assignments = [];

  for (let index = 0; index < found.length; index += 1) {
    const habitat = found[index];
    const workId = `TEST-ASR-${String(index + 1).padStart(3, "0")}`;
    const status = statuses[index % statuses.length];
    const physicalProgress = status === "completed" ? 100 : 10 + (index * 11) % 85;
    const approvedCost = 250000 + index * 75000;
    const contractorName = `TEST DATA - Development Contractor ${index + 1}`;
    const startDate = new Date(2026, 0, 5 + index);
    const targetDate = new Date(2026, 5 + (index % 4), 20);

    const work = {
      workId,
      isTestData: true,
      officialWorkName: `TEST DATA - ${assetTypes[index % assetTypes.length]} monitoring record for ${habitat.habitation}`,
      department: departments[index % departments.length],
      assetType: assetTypes[index % assetTypes.length],
      mandal: habitat.mandal,
      gramPanchayat: habitat.gramPanchayat,
      habitation: habitat.habitation,
      habitationId: habitat._id,
      location: habitat.location,
      grant: "TEST - Development Grant",
      scheme: "TEST - ASR Monitoring Scheme",
      financialYear: "2026-2027",
      sanctionReference: `TEST-SANCTION-${String(index + 1).padStart(4, "0")}`,
      approvedCost,
      contractor: {
        name: contractorName,
        registrationNumber: `TEST-CON-${String(index + 1).padStart(4, "0")}`,
        phone: null
      },
      responsibleOfficers: {
        engineeringAssistant: { name: `TEST EA ${index + 1}`, designation: "Engineering Assistant" },
        ae: { name: `TEST AE ${index + 1}`, designation: "Assistant Engineer" },
        aee: { name: `TEST AEE ${index + 1}`, designation: "Assistant Executive Engineer" },
        dee: { name: `TEST DEE ${index + 1}`, designation: "Deputy Executive Engineer" },
        ee: { name: `TEST EE ${index + 1}`, designation: "Executive Engineer" }
      },
      startDate,
      targetDate,
      approvedExtension: index % 4 === 2 ? "TEST - 30 days approved extension" : null,
      physicalProgress,
      handoverStatus: status === "completed" ? "pending_handover" : "in_progress",
      status,
      stoppageReason: ["delayed", "stopped", "on_hold"].includes(status)
        ? "TEST DATA - Pending dependency / field clarification"
        : null,
      responsibleOfficer: ["delayed", "stopped", "on_hold"].includes(status)
        ? `TEST EA ${index + 1}`
        : null,
      nextActionDeadline: ["delayed", "stopped", "on_hold"].includes(status)
        ? new Date(2026, 11, 31)
        : null,
      notes: "Clearly labelled test record. Replace with official data before production use."
    };
    works.push(work);
  }

  const createdWorks = await Work.insertMany(works);

  for (const work of createdWorks) {
    const workIndex = createdWorks.findIndex((item) => item._id.equals(work._id));
    const claimed = work.approvedCost * 0.42;
    const certified = work.approvedCost * 0.39;
    const netPassed = work.approvedCost * 0.36;
    const paid = work.status === "completed" ? netPassed : netPassed * 0.7;

    bills.push({
      work: work._id,
      workId: work.workId,
      billNumber: `TEST-BILL-${workIndex + 1}`,
      billDate: new Date(2026, 8, 10 + workIndex),
      claimedAmount: claimed,
      certifiedAmount: certified,
      netAmountPassed: netPassed,
      paidAmount: paid,
      paymentStatus: paid >= netPassed ? "paid" : "partially_paid",
      remarks: "TEST DATA - illustrative payment record"
    });

    for (const [role, officer] of Object.entries({
      "Engineering Assistant": work.responsibleOfficers.engineeringAssistant,
      "AE": work.responsibleOfficers.ae,
      "AEE": work.responsibleOfficers.aee,
      "DEE": work.responsibleOfficers.dee,
      "EE": work.responsibleOfficers.ee
    })) {
      assignments.push({
        work: work._id,
        workId: work.workId,
        officerName: officer.name,
        designation: officer.designation,
        role,
        assignedFrom: work.startDate,
        active: true,
        responsibility: "TEST DATA - monitoring and verification"
      });
    }
  }

  await Bill.insertMany(bills);
  await Assignment.insertMany(assignments);

  console.log(`Seeded ${createdWorks.length} clearly labelled TEST-ASR works`);
  console.log(`Seeded ${bills.length} test bills and ${assignments.length} test assignments`);
  await mongoose.disconnect();
}

run().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
