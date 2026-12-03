import jwt from 'jsonwebtoken';
import { normalizeEnvValue } from '../utils/env.js';

export const requireAuth = (req, res, next) => {
	try {
		const authorization = req.get('authorization') || '';
		const bearerMatch = authorization.match(/^Bearer\s+(.+)$/i);
		const token = bearerMatch?.[1]?.trim() || req.cookies?.token;

		if (!token) {
			res.set('WWW-Authenticate', 'Bearer');
			return res.status(401).json({
				success: false,
				message: 'Authentication required. Log in at POST /api/auth/login, then send the returned token as a Bearer token.',
			});
		}

		const secret = normalizeEnvValue(process.env.JWT_SECRET);
		if (!secret) {
			return res.status(500).json({ success: false, message: 'Server misconfigured' });
		}

		const decoded = jwt.verify(token, secret);
		req.user = decoded;
		return next();
	} catch (error) {
		res.set('WWW-Authenticate', 'Bearer error="invalid_token"');
		return res.status(401).json({ success: false, message: 'Your login token is invalid or expired. Please log in again.' });
	}
};

export const requireAdmin = (req, res, next) => {
	if (req.user?.role !== 'admin') {
		return res.status(403).json({ success: false, message: 'Administrator access required' });
	}
	return next();
};
