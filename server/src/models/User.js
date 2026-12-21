import mongoose from 'mongoose';

export const USER_ROLES = Object.freeze(['fan', 'admin']);

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: 'fan',
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

userSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    email: this.email,
    name: this.name,
    role: this.role,
    createdAt: this.createdAt,
  };
};

userSchema.set('toJSON', {
  transform(_doc, ret) {
    return {
      id: ret._id.toString(),
      email: ret.email,
      name: ret.name,
      role: ret.role,
      createdAt: ret.createdAt,
    };
  },
});

export const User = mongoose.models.User || mongoose.model('User', userSchema);
