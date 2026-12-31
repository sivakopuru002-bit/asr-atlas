import "dotenv/config";
import fs from "fs";
import path from "path";
import { DOMParser } from "@xmldom/xmldom";
import { kml } from "@tmcw/togeojson";

const sourceDirectory = process.env.KML_SOURCE_DIRECTORY
  ? path.resolve(process.env.KML_SOURCE_DIRECTORY)
  : path.resolve("C:/Users/Aarohan/Downloads");

const outputDirectory = path.resolve("public/geojson");
fs.mkdirSync(outputDirectory, { recursive: true });

const sources = [
  {
    id: "mandal-boundaries",
    name: "ASR Mandal Boundaries",
    file: "ASR_Mandal_Boundaries.kml"
  },
  {
    id: "village-boundaries",
    name: "ASR Village Boundaries",
    file: "ASR_Village_Boundaries.kml"
  },
  {
    id: "itda-paderu-atlas",
    name: "ITDA Paderu Atlas",
    file: "ITDA Paderu Atlas.kml"
  }
];

for (const source of sources) {
  const sourcePath = path.join(sourceDirectory, source.file);
  if (!fs.existsSync(sourcePath)) {
    console.warn(`Skipping missing KML: ${sourcePath}`);
    continue;
  }

  const document = new DOMParser().parseFromString(
    fs.readFileSync(sourcePath, "utf8"),
    "application/xml"
  );
  const geoJson = kml(document);
  const outputPath = path.join(outputDirectory, `${source.id}.geojson`);
  fs.writeFileSync(outputPath, JSON.stringify(geoJson));

  console.log(
    `Converted ${source.file}: ${geoJson.features?.length || 0} features -> ${outputPath}`
  );
}
