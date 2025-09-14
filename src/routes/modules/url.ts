import { Router } from 'express';
import urlController from '../../controllers/url/url.controller';
import VerifyToken from '../../middleware/AuthMiddleware';
import { apiLimiter } from '../../middleware/apiLimiter';

const router = Router();

router.get('/:id', apiLimiter, VerifyToken, urlController.index);

export default router;