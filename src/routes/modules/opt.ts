import { Router } from 'express';
import otpMailController from '../../controllers/otpMail/otpMail.controller';;
import { apiLimiter } from '../../middleware/apiLimiter';

const router = Router();

router.post('/', apiLimiter, otpMailController.send);
router.post('/verify', apiLimiter, otpMailController.verify)


export default router;