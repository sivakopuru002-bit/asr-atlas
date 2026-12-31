import mongoose from "mongoose";
import Habitation from "../models/Habitation.js";

export async function getStats(req, res, next) {
  try {
    const [total, connected, unconnected, unmapped] = await Promise.all([
      Habitation.countDocuments(),
      Habitation.countDocuments({ connectivityStatus: "connected" }),
      Habitation.countDocuments({ connectivityStatus: "unconnected" }),
      Habitation.countDocuments({ hasValidCoordinates: false })
    ]);
    res.json({ total, connected, unconnected, unmapped });
  } catch (error) {
    next(error);
  }
}

export async function getMandals(req, res, next) {
  try {
    const mandals = await Habitation.distinct("mandal");
    res.json(mandals.sort((a, b) => a.localeCompare(b)));
  } catch (error) {
    next(error);
  }
}

export async function getGramPanchayats(req, res, next) {
  try {
    const filter = req.query.mandal ? { mandal: req.query.mandal } : {};
    const gramPanchayats = await Habitation.distinct("gramPanchayat", filter);
    res.json(gramPanchayats.sort((a, b) => a.localeCompare(b)));
  } catch (error) {
    next(error);
  }
}

export async function getHabitations(req, res, next) {
  try {
    const { mandal, gramPanchayat, status, mapped, habitationId } = req.query;
    const filter = {};
    if (habitationId) {
      if (!mongoose.isValidObjectId(habitationId)) {
        return res.status(400).json({ message: "habitationId must be a valid MongoDB ObjectId" });
      }
      filter._id = habitationId;
    }
    if (mandal) filter.mandal = mandal;
    if (gramPanchayat) filter.gramPanchayat = gramPanchayat;
    if (status) filter.connectivityStatus = status;
    if (mapped === "true") filter.hasValidCoordinates = true;
    if (mapped === "false") filter.hasValidCoordinates = false;

    const habitations = await Habitation.find(filter)
      .select("mandalCode mandal gramPanchayat habitation householdCount accessType connectivityStatus location hasValidCoordinates workDetails")
      .sort({ mandal: 1, gramPanchayat: 1, habitation: 1 })
      .lean();
    res.json(habitations);
  } catch (error) {
    next(error);
  }
}

export async function getHabitation(req, res, next) {
  try {
    const habitation = await Habitation.findById(req.params.id).lean();
    if (!habitation) return res.status(404).json({ message: "Habitation not found" });
    res.json(habitation);
  } catch (error) {
    next(error);
  }
}

export async function getUnmapped(req, res, next) {
  try {
    const unmapped = await Habitation.find({ hasValidCoordinates: false })
      .select("mandal gramPanchayat habitation householdCount accessType connectivityStatus")
      .sort({ mandal: 1, gramPanchayat: 1, habitation: 1 })
      .lean();
    res.json(unmapped);
  } catch (error) {
    next(error);
  }
}
