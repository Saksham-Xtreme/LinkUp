import dotenv from "dotenv";
import mongoose from "mongoose";
import { Meeting } from "../models/meeting.model.js";

dotenv.config();

try {
  await mongoose.connect(process.env.MONGO_URI);
  const indexes = await Meeting.collection.indexes();
  if (indexes.some((index) => index.name === "meeting_code_1")) {
    await Meeting.collection.dropIndex("meeting_code_1");
  }
  await Meeting.collection.createIndex(
    { user_id: 1, meeting_code: 1 },
    { unique: true, name: "user_meeting_code_unique" },
  );
  console.log("Meeting history index migration completed.");
} catch (error) {
  console.error("Meeting history index migration failed:", error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
