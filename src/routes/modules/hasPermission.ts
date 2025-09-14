import { Router } from 'express';
import hasPermissionController from '../../controllers/hasPermission/hasPermission.controller';
import VerifyToken from '../../middleware/AuthMiddleware';
import { apiLimiter } from '../../middleware/apiLimiter';

const router = Router();

router.get('/:id', VerifyToken, apiLimiter, hasPermissionController.index);
router.get('/client/:id', VerifyToken, apiLimiter, hasPermissionController.getPermissionClient)

export default router;