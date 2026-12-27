import mongoose from 'mongoose';

/**
 * A staff member asked for a new password from the login page ("Forgot password?").
 * The admin sees it on the Staff page and sets a new password; the request then closes by itself.
 */
const passwordResetSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }, // set when the sign-in email matched an account
    matchedBy: { type: String, enum: ['email', 'name', 'message'] }, // how the account was found
    who: { type: String, maxlength: 200 }, // the email or name they typed
    note: { type: String, maxlength: 500 }, // the staff member's message (who they are, how to reach them)
    ip: { type: String, maxlength: 80 },
    device: { type: String, maxlength: 80 },
    status: { type: String, enum: ['pending', 'done', 'dismissed'], default: 'pending' },
    handledBy: { type: String, maxlength: 120 },
    handledAt: Date,
    expiresAt: { type: Date, default: () => new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), index: { expires: 0 } }
  },
  { timestamps: true }
);

export const PasswordReset = mongoose.models.PasswordReset || mongoose.model('PasswordReset', passwordResetSchema);
