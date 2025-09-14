import { Router } from 'express';
import SuperAdminController from '../../controllers/superAdmin/superAdmin.controller';
import VerifyToken from '../../middleware/AuthMiddleware';
import { apiLimiter } from '../../middleware/apiLimiter';

const router = Router();

router.post('/', apiLimiter, SuperAdminController.store);
router.get('/client', VerifyToken, apiLimiter, SuperAdminController.index);
router.put('/block-access/:id', VerifyToken, apiLimiter, SuperAdminController.blockAccess);
router.put('/upgrade/:id', VerifyToken, apiLimiter, SuperAdminController.upgrade);
router.post('/custom', VerifyToken, apiLimiter, SuperAdminController.custom);

export default router;