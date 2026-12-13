import mongoose from "mongoose";

const meetingSchema = new mongoose.Schema(
{
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  meeting_code: {
    type: String,
    required: true
  },

  date: {
    type: Date,
    default: Date.now
  },

  duration_seconds: {
    type: Number,
    default: null,
    min: 0
  },

  duration_at_start_seconds: {
    type: Number,
    default: 0,
    min: 0
  },

  call_started_at: {
    type: Date,
    default: null
  },

  ended_at: {
    type: Date,
    default: null
  }
},
{ timestamps: true }
);

meetingSchema.index(
  { user_id: 1, meeting_code: 1 },
  { unique: true, name: "user_meeting_code_unique" },
);

const Meeting = mongoose.model("Meeting", meetingSchema);

export { Meeting };
