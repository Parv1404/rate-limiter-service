import jwt, { JwtPayload } from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import dotenv from 'dotenv';

dotenv.config();

// Augment Express Request so req.user is available throughout the app
declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload & { email?: string; org_name?: string };
      org_name?: string; // set by apiKeyMiddleware
    }
  }
}

export const authMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = req.header('authorization')?.split(' ')[1];
    if (!token) {
      return res.status(401).send({ success: false, message: 'No token provided' });
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      console.error('JWT_SECRET is not configured');
      return res.status(500).send({
        success: false,
        message: 'Authentication service is not configured',
      });
    }

    const decoded = await new Promise<JwtPayload>((resolve, reject) => {
      jwt.verify(token, jwtSecret, (err, payload) => {
        if (err || !payload || typeof payload === 'string') reject(err);
        else resolve(payload as JwtPayload);
      });
    });

    req.user = decoded;
    next();
  } catch (error) {
    console.log(error);
    res.status(401).send({ success: false, message: 'Un-Authorized user' });
  }
};
