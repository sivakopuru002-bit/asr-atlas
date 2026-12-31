import fs from "fs";
import path from "path";
import { Router } from "express";

const router = Router();
const geoJsonDirectory = path.resolve("public/geojson");

router.get("/layers", (req, res) => {
  const layers = [
    {
      id: "mandal-boundaries",
      name: "ASR Mandal Boundaries",
      url: "/geojson/mandal-boundaries.geojson",
      defaultEnabled: true
    },
    {
      id: "village-boundaries",
      name: "ASR Village Boundaries",
      url: "/geojson/village-boundaries.geojson",
      defaultEnabled: false
    },
    {
      id: "itda-paderu-atlas",
      name: "ITDA Paderu Atlas",
      url: "/geojson/itda-paderu-atlas.geojson",
      defaultEnabled: false
    }
  ].filter((layer) => fs.existsSync(path.join(geoJsonDirectory, path.basename(layer.url))));

  res.json(layers);
});

export default router;
