import { Router } from 'express';
import DealsController from '../../controllers/deals/deals.controller';
import VerifyToken from '../../middleware/AuthMiddleware';
import { apiLimiter } from '../../middleware/apiLimiter';
import multer from 'multer';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

router.get('/:id', VerifyToken, apiLimiter, DealsController.index);
router.post('/', VerifyToken, apiLimiter, DealsController.store);
router.put('/:id', VerifyToken, apiLimiter, DealsController.update);
router.delete('/:id', VerifyToken, apiLimiter, DealsController.delete);
router.put('/edit/:id', VerifyToken, apiLimiter, DealsController.editDeal);
router.post('/copy', VerifyToken, apiLimiter, DealsController.copyDeal);
router.put('/save/:id', VerifyToken, apiLimiter, DealsController.saveDeal);

router.get('/user/:id', VerifyToken, apiLimiter, DealsController.getDealUsers);
router.post('/user', VerifyToken, apiLimiter, DealsController.addDealUsers);
router.put('/user/:id', VerifyToken, apiLimiter, DealsController.updateAssignUser);
router.delete('/user/:id', VerifyToken, apiLimiter, DealsController.deleteAssignUser);
router.put('/user/updated-date/:id', VerifyToken, apiLimiter, DealsController.updatedDate);

router.post('/attachment/:id', VerifyToken, apiLimiter, upload.single('attachments'), DealsController.Attachments);
router.delete('/attachment/:id', VerifyToken, apiLimiter, DealsController.deleteAttachments);


export default router;