import { Router } from 'express';
import ProfileController from '../../controllers/profile/profile.controller';
import VerifyToken from '../../middleware/AuthMiddleware';
import { apiLimiter } from '../../middleware/apiLimiter';
import multer from 'multer';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

router.put('/:id', VerifyToken, apiLimiter, upload.single('avatar_url'), ProfileController.profile);
router.put('/password/:id', VerifyToken, apiLimiter, ProfileController.updatePassword);


export default router;
