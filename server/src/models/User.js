import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

export const ROLES = ['admin', 'doctor', 'receptionist', 'editor'];
export const PERMISSIONS = ['appointments', 'blog', 'categories', 'staff', 'settings'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 200 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: 'receptionist' },
    permissions: {
      appointments: { type: Boolean, default: false },
      blog: { type: Boolean, default: false },
      categories: { type: Boolean, default: false },
      staff: { type: Boolean, default: false },
      settings: { type: Boolean, default: false }
    },
    active: { type: Boolean, default: true },
    lastLoginAt: Date,
    // Admin two-step login code (stored hashed, short-lived)
    loginCodeHash: { type: String, select: false },
    loginCodeExpires: { type: Date, select: false },
    loginCodeAttempts: { type: Number, default: 0, select: false },
    // Brute-force protection: wrong passwords in a row, and until when the account is locked.
    failedLogins: { type: Number, default: 0, select: false },
    lockedUntil: { type: Date, select: false }
  },
  { timestamps: true }
);

userSchema.methods.setPassword = async function setPassword(plain) {
  this.passwordHash = await bcrypt.hash(plain, 12);
};

userSchema.methods.checkPassword = function checkPassword(plain) {
  return bcrypt.compare(plain, this.passwordHash || '');
};

/** Admins can do everything; everyone else only what is ticked. */
userSchema.methods.can = function can(permission) {
  if (!this.active) return false;
  if (this.role === 'admin') return true;
  return Boolean(this.permissions?.[permission]);
};

userSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    permissions: Object.fromEntries(PERMISSIONS.map((k) => [k, this.role === 'admin' || !!this.permissions?.[k]])),
    active: this.active,
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt
  };
};

export const User = mongoose.model('User', userSchema);
