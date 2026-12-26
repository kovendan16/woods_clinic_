import mongoose from 'mongoose';

export const APPOINTMENT_STATUSES = ['Pending', 'Confirmed', 'Completed', 'Cancelled'];
export const TIME_SLOTS = ['9 AM', '10 AM', '11 AM', '12 PM', '1 PM', '5 PM', '6 PM', '7 PM', '8 PM', '9 PM'];

const appointmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    email: { type: String, trim: true, lowercase: true, maxlength: 200 },
    dateOfBirth: { type: String, maxlength: 20 }, // older bookings only; the form now asks for age
    age: { type: Number, min: 0, max: 120 },
    gender: { type: String, trim: true, maxlength: 80 },
    consultationType: { type: String, enum: ['At the clinic', 'Online'], default: 'At the clinic' },
    service: { type: String, trim: true, maxlength: 120, default: 'General consultation' },
    doctor: { type: String, trim: true, maxlength: 120, default: 'No preference' },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // YYYY-MM-DD
    time: { type: String, required: true, enum: TIME_SLOTS },
    reason: { type: String, trim: true, maxlength: 2000 },
    status: { type: String, enum: APPOINTMENT_STATUSES, default: 'Pending', index: true },
    source: { type: String, enum: ['website', 'staff'], default: 'website' },
    handledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    notes: { type: String, trim: true, maxlength: 2000 },
    // Answers to custom questions added to the booking form (label kept in case the question is later removed).
    extra: [{ _id: false, key: String, label: String, value: String }],
    // WhatsApp confirmation to the patient (see services/whatsapp.js).
    // When staff marked the visit Completed (cleared if the status changes back)
    completedAt: Date,
    whatsapp: { confirmSentAt: Date, confirmError: { type: String, maxlength: 300 } },
    // Online consultations: our own video room (/meet/<room>), an optional replacement link set by staff
    // (e.g. a Google Meet or Zoom link) and an optional backup link.
    meeting: {
      room: { type: String, maxlength: 40 },
      link: { type: String, trim: true, maxlength: 500 },
      altLink: { type: String, trim: true, maxlength: 500 }
    },
    // The visit this one was booked from (via "Next appointment").
    followUpOf: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment' },
    // Attached reports (PDF/CSV), stored privately on disk; see routes/appointments.js.
    files: [
      {
        name: { type: String, maxlength: 200 },
        stored: { type: String, maxlength: 80 },
        kind: { type: String, enum: ['pdf', 'csv'] },
        size: Number,
        uploadedBy: { type: String, maxlength: 120 },
        uploadedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        uploadedAt: { type: Date, default: Date.now }
      }
    ]
  },
  { timestamps: true }
);

appointmentSchema.index({ date: 1, time: 1 });

export const Appointment = mongoose.model('Appointment', appointmentSchema);
