import mongoose from 'mongoose';

/**
 * Patient feedback sent from a feedback link. Staff approve it before it is shown
 * in the testimonials on the website (and only if the patient agreed to that).
 */
const reviewSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 }, // as it may be shown on the website
    rating: { type: Number, required: true, min: 1, max: 5 },
    text: { type: String, required: true, maxlength: 2000 },
    service: { type: String, maxlength: 120 },
    publish: { type: Boolean, default: false }, // the patient agreed it may be shown on the website
    status: { type: String, enum: ['pending', 'approved', 'hidden'], default: 'pending', index: true },
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment' },
    decidedBy: { type: String, maxlength: 120 },
    decidedAt: Date
  },
  { timestamps: true }
);
reviewSchema.index({ status: 1, createdAt: -1 });

export const Review = mongoose.models.Review || mongoose.model('Review', reviewSchema);

/** A one-time feedback link staff share with a patient. Only a hash of the token is stored. */
const feedbackLinkSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    name: { type: String, maxlength: 80 },
    phone: { type: String, maxlength: 30 },
    service: { type: String, maxlength: 120 },
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment' },
    createdBy: { type: String, maxlength: 120 },
    usedAt: Date,
    expiresAt: { type: Date, required: true, index: { expires: 0 } }
  },
  { timestamps: true }
);

export const FeedbackLink = mongoose.models.FeedbackLink || mongoose.model('FeedbackLink', feedbackLinkSchema);
