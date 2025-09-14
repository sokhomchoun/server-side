import { Router } from 'express';
import AuthController from '../../controllers/auth/auth.controller';
import { signinLimiter } from '../../middleware/apiLimiter';

const router = Router();

router.post('/signin', signinLimiter, AuthController.signin);
router.post('/valid-token', AuthController.validToken);

export default router;