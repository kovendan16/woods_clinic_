import mongoose from 'mongoose';

/**
 * Admin sign-in waiting for approval by email.
 * After the right password, the admin gets an email with an approval link (secret `token`).
 * The browser that typed the password waits with its own secret `key` and gets the session
 * only after the link was approved. Only hashes of both secrets are stored.
 */
const loginRequestSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true },
    keyHash: { type: String, required: true },
    status: { type: String, enum: ['pending', 'approved', 'denied', 'used'], default: 'pending' },
    ip: { type: String, maxlength: 80 },
    device: { type: String, maxlength: 120 },
    decidedAt: Date,
    // Deleted automatically shortly after it expires.
    expiresAt: { type: Date, required: true, index: { expires: 0 } }
  },
  { timestamps: true }
);

export const LoginRequest = mongoose.model('LoginRequest', loginRequestSchema);
