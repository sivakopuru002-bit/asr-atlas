import "dotenv/config";
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import XLSX from "xlsx";
import Habitation from "../src/models/Habitation.js";

const workbookPath = process.env.ASR_WORKBOOK_PATH ||
  "C:/Users/Aarohan/Downloads/ASR_Mandal_GP_Habitation_Assets_Roads_With_Photos.xlsx";

const clean = (value) => {
  if (value === undefined || value === null) return "";
  return String(value).trim();
};

const keyOf = (mandal, gp, habitation) =>
  [mandal, gp, habitation].map((value) => clean(value).toLowerCase()).join("|");

function validCoordinate(lat, lng) {
  return typeof lat === "number" && typeof lng === "number" &&
    Number.isFinite(lat) && Number.isFinite(lng) &&
    lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

function readHouseholdCounts() {
  const source = process.env.ASR_HOUSEHOLD_COUNTS_PATH;
  if (!source) return new Map();

  const absolute = path.resolve(source);
  if (!fs.existsSync(absolute)) {
    throw new Error(`Household counts file not found: ${absolute}`);
  }

  if (absolute.toLowerCase().endsWith(".json")) {
    const data = JSON.parse(fs.readFileSync(absolute, "utf8"));
    const map = new Map();
    for (const [key, count] of Object.entries(data)) {
      map.set(key.toLowerCase(), Number(count));
    }
    return map;
  }

  const workbook = XLSX.readFile(absolute);
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: null });
  const map = new Map();
  for (const row of rows) {
    const mandal = clean(row.Mandal);
    const gp = clean(row["Gram Panchayat"] || row.GramPanchayat);
    const habitation = clean(row.Habitation);
    const count = Number(row["Households"] ?? row.households ?? row.householdCount);
    if (mandal && gp && habitation && Number.isFinite(count) && count >= 0) {
      map.set(keyOf(mandal, gp, habitation), count);
    }
  }
  return map;
}

function sheetRows(workbook, sheetName) {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: null, range: 2 });
  return rows;
}

async function run() {
  if (!fs.existsSync(workbookPath)) {
    throw new Error(`Workbook not found: ${workbookPath}`);
  }

  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/asr_atlas");
  await Habitation.syncIndexes();
  const workbook = XLSX.readFile(workbookPath, { cellDates: false });
  const householdCounts = readHouseholdCounts();

  const noRoadRows = sheetRows(workbook, "Habitations_No_Road");
  const unconnectedKeys = new Map();
  for (const row of noRoadRows) {
    const key = keyOf(row.Mandal, row["Gram Panchayat"], row.Habitation);
    if (key !== "||") unconnectedKeys.set(key, clean(row["What is on the map within 500 m"]));
  }

  const roadSheetTypes = new Map([
    ["BT_Roads", "BT"],
    ["WBM_Roads", "WBM"],
    ["GSB_Gravel_Roads", "GSB / Gravel"],
    ["CC_Roads", "CC"],
    ["Formation_Roads", "Formation"],
    ["Unformed_Roads", "Unformed"],
    ["Roads_Type_Not_Recorded", "Not recorded"]
  ]);

  const roadInfo = new Map();
  for (const [sheetName, accessType] of roadSheetTypes) {
    for (const row of sheetRows(workbook, sheetName)) {
      const key = keyOf(row.Mandal, row["Gram Panchayat"], row.Habitation);
      if (key === "||") continue;
      if (!roadInfo.has(key)) roadInfo.set(key, []);
      roadInfo.get(key).push({
        category: "Road",
        name: clean(row["Road name"]),
        status: clean(row["Condition / status"]),
        details: `${accessType}${row["Drawn length (km)"] != null ? ` - ${row["Drawn length (km)"]} km` : ""}`
      });
    }
  }

  const assetWorks = new Map();
  const excludedSheets = new Set([
    "Mandal_GP_Habitations", "Index", "GP_Summary", "Building_Summary", "Road_Summary",
    ...roadSheetTypes.keys(), "Habitations_No_Road"
  ]);
  for (const sheetName of workbook.SheetNames) {
    if (excludedSheets.has(sheetName)) continue;
    for (const row of sheetRows(workbook, sheetName)) {
      const mandal = row.Mandal;
      const gp = row["Gram Panchayat"];
      const habitation = row.Habitation;
      const key = keyOf(mandal, gp, habitation);
      if (key === "||") continue;
      if (!assetWorks.has(key)) assetWorks.set(key, []);
      const name = clean(row["Name of the Asset"] || row["Asset"] || row["Building name"] ||
        row["School name"] || row["Facility name"] || row["Road name"] || sheetName);
      const status = clean(row["Present Status"] || row["Condition"] ||
        row["Condition / status"] || row.Status);
      const details = clean(row["Field notes"] || row["Remarks"] || row["Details"]);
      assetWorks.get(key).push({
        category: sheetName.replaceAll("_", " "),
        name,
        status,
        details
      });
    }
  }

  const mainRows = sheetRows(workbook, "Mandal_GP_Habitations");
  const records = [];
  for (let index = 0; index < mainRows.length; index += 1) {
    const row = mainRows[index];
    if (!clean(row.Mandal) || !clean(row["Gram Panchayat"]) || !clean(row.Habitation)) continue;

    const mandal = clean(row.Mandal);
    const gp = clean(row["Gram Panchayat"]);
    const habitation = clean(row.Habitation);
    const lat = typeof row.Latitude === "number" ? row.Latitude : null;
    const lng = typeof row.Longitude === "number" ? row.Longitude : null;
    const key = keyOf(mandal, gp, habitation);
    const isMapped = validCoordinate(lat, lng);

    let connectivityStatus = "not_recorded";
    let accessType = "Not recorded";
    if (unconnectedKeys.has(key)) {
      connectivityStatus = "unconnected";
      accessType = unconnectedKeys.get(key) || "Unconnected";
    } else if (roadInfo.has(key)) {
      connectivityStatus = "connected";
      accessType = [...new Set(roadInfo.get(key).map((item) => item.details.split(" - ")[0]))].join(", ");
    }

    const householdCount = householdCounts.get(key) ?? null;
    const workDetails = [
      ...(roadInfo.get(key) || []),
      ...(assetWorks.get(key) || [])
    ].slice(0, 50);

    records.push({
      mandalCode: clean(row["Mandal code"]),
      mandal,
      gramPanchayat: gp,
      habitation,
      householdCount,
      accessType,
      connectivityStatus,
      location: isMapped ? { type: "Point", coordinates: [lng, lat] } : undefined,
      hasValidCoordinates: isMapped,
      workDetails,
      sourceRow: index + 4
    });
  }

  await Habitation.deleteMany({});
  const bulk = await Habitation.insertMany(records, { ordered: false });
  const unmappedCount = bulk.filter((item) => !item.hasValidCoordinates).length;

  console.log(`Imported ${bulk.length} real workbook records`);
  console.log(`Mapped: ${bulk.length - unmappedCount}; unmapped: ${unmappedCount}`);
  console.log("Note: householdCount remains null unless ASR_HOUSEHOLD_COUNTS_PATH is supplied.");
  await mongoose.disconnect();
}

run().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
