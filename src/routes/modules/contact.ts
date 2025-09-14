import { Router } from 'express';
import ContactController from '../../controllers/contact/contact.controller';
import VerifyToken from '../../middleware/AuthMiddleware';
import multer from 'multer';
import { apiLimiter } from '../../middleware/apiLimiter';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

// categories
router.get('/categories/:id', VerifyToken, apiLimiter, ContactController.getCategories);
router.post('/categories', VerifyToken, apiLimiter, ContactController.addCategories);
router.put('/categories/:id', VerifyToken, apiLimiter, ContactController.updateCategories);
router.delete('/categories/:id', apiLimiter, ContactController.deleteCategories);

// contact
router.get('/:id', VerifyToken, apiLimiter, ContactController.index);
router.post('/', VerifyToken, apiLimiter, upload.array('attachments', 10), ContactController.store);
router.put('/:id', VerifyToken, apiLimiter, upload.array('attachments', 10), ContactController.update);
router.delete('/:id', VerifyToken, apiLimiter, upload.array('attachments'), ContactController.delete);
router.post('/import', VerifyToken, apiLimiter, ContactController.import);
router.get('/export/:id', VerifyToken, apiLimiter, ContactController.export);
router.post('/share', VerifyToken, apiLimiter, ContactController.share);
router.put('/share/update', VerifyToken, apiLimiter, ContactController.updateContactShare);
router.post('/notifications', VerifyToken, apiLimiter, ContactController.notifications);
router.post('/markall', VerifyToken, apiLimiter, ContactController.markAll);
router.get('/team/:id', VerifyToken, apiLimiter, ContactController.team);

// archive contact 
router.put('/archive/:id', VerifyToken, apiLimiter, ContactController.archiveContact);
router.get('/archive/:id', VerifyToken, apiLimiter, ContactController.viewArchiveContact);
router.put('/archive-restore/:id', VerifyToken, apiLimiter, ContactController.restoreArchiveContact);

export default router;