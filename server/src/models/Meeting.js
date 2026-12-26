import mongoose from 'mongoose';

/**
 * Video consultation rooms (our own WebRTC calls at /meet/<room>).
 * A room belongs to an online appointment, or is an "instant" meeting started by staff.
 */
const meetingSchema = new mongoose.Schema(
  {
    room: { type: String, required: true, unique: true, index: true }, // unguessable code in the link
    kind: { type: String, enum: ['appointment', 'instant'], required: true },
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', index: true },
    title: { type: String, trim: true, maxlength: 120, default: 'Video consultation' },
    startsAt: { type: Date, required: true },
    opensAt: { type: Date, required: true }, // patients can join from here...
    closesAt: { type: Date, required: true }, // ...until here (staff can always join)
    altLink: { type: String, trim: true, maxlength: 500 }, // backup link, e.g. Google Meet
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    guestJoinedAt: Date,
    // A patient who arrived before the room opened and asked to be let in early
    knock: { name: { type: String, maxlength: 60 }, at: Date }
  },
  { timestamps: true }
);
export const Meeting = mongoose.models.Meeting || mongoose.model('Meeting', meetingSchema);

/** Who is in a room right now. Rows vanish a few minutes after the last poll. */
const peerSchema = new mongoose.Schema({
  room: { type: String, required: true, index: true },
  peer: { type: String, required: true, unique: true },
  name: { type: String, maxlength: 60 },
  role: { type: String, enum: ['host', 'guest'], default: 'guest' },
  seen: { type: Date, default: Date.now, expires: 600 }
});
export const MeetPeer = mongoose.models.MeetPeer || mongoose.model('MeetPeer', peerSchema);

/** WebRTC handshake messages (offer / answer / ICE candidates) waiting to be picked up. */
const signalSchema = new mongoose.Schema({
  room: { type: String, required: true },
  to: { type: String, required: true, index: true },
  from: { type: String, required: true },
  type: { type: String, enum: ['offer', 'answer', 'ice', 'bye'], required: true },
  data: mongoose.Schema.Types.Mixed,
  at: { type: Date, default: Date.now, expires: 600 }
});
export const MeetSignal = mongoose.models.MeetSignal || mongoose.model('MeetSignal', signalSchema);
