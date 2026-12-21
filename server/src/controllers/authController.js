import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { AppError } from '../utils/errors.js';
import { signToken } from '../utils/jwt.js';

export function createAuthController(env) {
  return {
    async signup(req, res) {
      const { email, password, name } = req.validated.body;

      const existing = await User.findOne({ email }).lean();
      if (existing) {
        throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
      }

      const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);

      // Public signup always assigns 'fan' regardless of any client-supplied role.
      let user;
      try {
        user = await User.create({
          email,
          name,
          passwordHash,
          role: 'fan',
        });
      } catch (err) {
        if (err?.code === 11000) {
          throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
        }
        throw err;
      }

      const token = signToken(user, env);
      return res.status(201).json({
        token,
        user: user.toPublicJSON(),
      });
    },

    async login(req, res) {
      const { email, password } = req.validated.body;

      const user = await User.findOne({ email }).select('+passwordHash');
      if (!user) {
        throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
      }

      const matches = await bcrypt.compare(password, user.passwordHash);
      if (!matches) {
        throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
      }

      const token = signToken(user, env);
      return res.status(200).json({
        token,
        user: user.toPublicJSON(),
      });
    },

    async me(req, res) {
      return res.status(200).json({
        user: req.user.toPublicJSON(),
      });
    },
  };
}
