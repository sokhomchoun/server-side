import express, { Request, Response } from 'express';
import rateLimit from 'express-rate-limit';

export const apiLimiter = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minutes
    max: 400,
    message: {
        status: 429,
        error: 'We have received too many requests, please try again later.',
    },
    keyGenerator: (req: Request) => {
        const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
        const clientIp = Array.isArray(ipAddress) ? ipAddress[0] : ipAddress || '';
        return clientIp;
    },

    standardHeaders: true,
    legacyHeaders: false,
});

export const signinLimiter = rateLimit({
    windowMs: 2 * 60 * 1000, // 2 minutes
    max: 40,
    message: {
        status: 429,
        error: 'We have received too many requests, please try again later.'
    },
    keyGenerator: (req) => {
        return req.body.email;
    },
    
    standardHeaders: true,
    legacyHeaders: false,
});
