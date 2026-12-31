import mongoose from "mongoose";

const workSchema = new mongoose.Schema(
  {
    category: { type: String, required: true },
    name: { type: String },
    status: { type: String },
    details: { type: String }
  },
  { _id: false }
);

const habitationSchema = new mongoose.Schema(
  {
    mandalCode: { type: String, trim: true },
    mandal: { type: String, required: true, index: true, trim: true },
    gramPanchayat: { type: String, required: true, index: true, trim: true },
    habitation: { type: String, required: true, trim: true },
    householdCount: { type: Number, min: 0, default: null },
    accessType: { type: String, trim: true, default: "Not recorded" },
    connectivityStatus: {
      type: String,
      enum: ["connected", "unconnected", "not_recorded"],
      required: true,
      index: true,
      default: "not_recorded"
    },
    location: {
      type: {
        type: String,
        enum: ["Point"],
        default: "Point"
      },
      coordinates: {
        type: [Number],
        validate: {
          validator(value) {
            return value.length === 2 &&
              value[0] >= -180 && value[0] <= 180 &&
              value[1] >= -90 && value[1] <= 90;
          },
          message: "Coordinates must contain valid [longitude, latitude]"
        }
      }
    },
    hasValidCoordinates: { type: Boolean, default: false, index: true },
    workDetails: { type: [workSchema], default: [] },
    sourceRow: { type: Number }
  },
  { timestamps: true }
);

habitationSchema.index({ location: "2dsphere" }, { sparse: true });
habitationSchema.index({ sourceRow: 1 }, { unique: true, sparse: true });

export default mongoose.model("Habitation", habitationSchema);
