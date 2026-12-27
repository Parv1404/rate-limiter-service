import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { client } from '../config/db.js';

const myColl = client.db('rate-limiter-service').collection('clients');

export const apiKeyMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawKey = req.header('x-api-key');
    if (!rawKey) {
      return res.status(401).json({ success: false, message: 'Missing x-api-key header' });
    }

    const hash = crypto.createHash('sha256').update(rawKey).digest('hex');
    const org = await myColl.findOne({ api_key_hash: hash });
    if (!org) {
      return res.status(401).json({ success: false, message: 'Invalid API key' });
    }

    req.org_name = org.org_name as string;
    next();
  } catch (error) {
    console.error('apiKeyMiddleware error:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};
