import "dotenv/config";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import zlib from "zlib";
import mongoose from "mongoose";
import Work from "../src/models/Work.js";
import User from "../src/models/User.js";
import ImageEvidence from "../src/models/ImageEvidence.js";

const evidenceDirectory = path.resolve("private/evidence");
fs.mkdirSync(evidenceDirectory, { recursive: true });

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuffer = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function createSyntheticDemoPng(workId, imageType) {
  const width = 640;
  const height = 480;
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 3;
      pixels[index] = 210 - Math.floor(y / 12);
      pixels[index + 1] = 225 - Math.floor(y / 18);
      pixels[index + 2] = 195 - Math.floor(y / 25);
    }
  }

  const rectangle = (left, top, right, bottom, color) => {
    for (let y = top; y < bottom; y += 1) {
      for (let x = left; x < right; x += 1) {
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const index = (y * width + x) * 3;
        pixels[index] = color[0];
        pixels[index + 1] = color[1];
        pixels[index + 2] = color[2];
      }
    }
  };

  rectangle(50, 330, 590, 430, [130, 130, 125]);
  rectangle(90, 260, 550, 330, [175, 175, 165]);
  rectangle(150, 120, 490, 260, [245, 245, 235]);
  if (imageType === "previous") {
    rectangle(150, 120, 490, 260, [235, 235, 225]);
  } else {
    rectangle(150, 120, 490, 260, [225, 225, 215]);
    rectangle(180, 150, 460, 230, [115, 145, 170]);
    rectangle(205, 180, 435, 230, [180, 200, 215]);
  }

  const scanlines = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * (1 + width * 3);
    scanlines[rowOffset] = 0;
    pixels.copy(scanlines, rowOffset + 1, y * width * 3, (y + 1) * width * 3);
  }

  const signature = `TEST DATA DEMO - ${workId} - ${imageType}`;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;

  const text = Buffer.from(`tEXtComment\0${signature}`, "binary");
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("tEXt", text),
    pngChunk("IDAT", zlib.deflateSync(scanlines)),
    pngChunk("IEND", Buffer.alloc(0))
  ]);
  return png;
}

async function run() {
  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/asr_atlas");

  const works = await Work.find({
    workId: /^TEST-ASR-/,
    isTestData: true
  }).sort({ workId: 1 }).lean();
  if (!works.length) {
    throw new Error("No TEST-ASR demo works found. Run npm run seed:module2 first.");
  }

  const demoUploader = await User.findOne({ employeeId: "DEMO-EA-001", active: true }).lean();
  const demoOfficer = await User.findOne({ employeeId: "DEMO-OFFICER-001", active: true }).lean();
  if (!demoUploader || !demoOfficer) {
    throw new Error("Run npm run seed:module3 first.");
  }

  let created = 0;
  let existing = 0;
  for (const work of works) {
    for (const imageType of ["previous", "current"]) {
      const png = createSyntheticDemoPng(work.workId, imageType);
      const sha256 = crypto.createHash("sha256").update(png).digest("hex");
      const duplicate = await ImageEvidence.findOne({ workId: work.workId, sha256 }).lean();
      if (duplicate) {
        existing += 1;
        continue;
      }

      const storageReference = `demo-${work.workId.toLowerCase()}-${imageType}-${crypto.randomUUID()}.png`;
      fs.writeFileSync(path.join(evidenceDirectory, storageReference), png, { mode: 0o600 });

      await ImageEvidence.create({
        work: work._id,
        workId: work.workId,
        imageUrl: `/api/evidence/file/${storageReference}`,
        storageReference,
        imageType,
        approvalStatus: "approved",
        uploadedBy: demoUploader._id,
        uploadedByName: demoUploader.name,
        uploadedAt: imageType === "previous"
          ? new Date("2026-11-01T09:00:00.000Z")
          : new Date("2026-12-01T09:00:00.000Z"),
        description: `SYNTHETIC DEMO IMAGE - ${imageType} evidence for TEST-ASR work ${work.workId}. Not real site evidence.`,
        isDemoData: true,
        originalName: `TEST-ASR-${work.workId}-${imageType}-DEMO.png`,
        mimeType: "image/png",
        sizeBytes: png.length,
        sha256,
        approvalHistory: [
          {
            action: "pending",
            by: demoUploader._id,
            at: new Date("2026-12-01T09:00:00.000Z"),
            comments: "Created by demo seed script"
          },
          {
            action: "approved",
            by: demoOfficer._id,
            at: new Date("2026-12-02T09:00:00.000Z"),
            comments: "DEMO ONLY - approved synthetic evidence for testing"
          }
        ]
      });
      created += 1;
    }
  }

  console.log(`Seeded ${created} demo evidence records; ${existing} already existed.`);
  await mongoose.disconnect();
}

run().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
