import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
dotenv.config();
export const authMiddleware = async (req, res, next) => {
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
        const decoded = await new Promise((resolve, reject) => {
            jwt.verify(token, jwtSecret, (err, payload) => {
                if (err || !payload || typeof payload === 'string')
                    reject(err);
                else
                    resolve(payload);
            });
        });
        req.user = decoded;
        next();
    }
    catch (error) {
        console.log(error);
        res.status(401).send({ success: false, message: 'Un-Authorized user' });
    }
};
