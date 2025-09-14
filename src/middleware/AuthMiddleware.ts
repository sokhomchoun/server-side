import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
interface AuthRequest extends Request { 
    userId?: string;
}
const VerifyToken = (req: AuthRequest, res: Response, next: NextFunction): void => {
    try {
        const authHeader = req.header('Authorization');
        if (!authHeader) {
            res.status(401).json({ message: 'Access denied. No token provided.' });
            return;
        }
        const parts = authHeader.split(' ');
        if (parts.length !== 2 || parts[0] !== 'Bearer') {
            res.status(401).json({ message: 'Access denied. Invalid token format.' });
            return;
        }
        const token = parts[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as { userId: string };
        req.userId = decoded.userId;
        next();
    } catch (err) {
        res.status(401).json({ message: 'Invalid token.' });
    }
};

export default VerifyToken;
