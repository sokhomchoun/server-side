import { Router } from 'express';
import noteController from '../../controllers/note/note.controller';
import VerifyToken from '../../middleware/AuthMiddleware';
import { apiLimiter } from '../../middleware/apiLimiter';

const router = Router();

router.post('/', VerifyToken, apiLimiter, noteController.store);
router.get('/:id', VerifyToken, apiLimiter, noteController.index);
router.put('/:id', VerifyToken, apiLimiter, noteController.update);
router.delete('/:id', VerifyToken, apiLimiter, noteController.delete);
router.put('/:id/archive', VerifyToken, apiLimiter, noteController.toggleArchive);
router.put('/:id/pin', VerifyToken, apiLimiter, noteController.togglePin);
router.put('/:id/toggle-delete', VerifyToken, apiLimiter, noteController.toggleDelete);
router.post('/:id/share', VerifyToken, apiLimiter, noteController.shareNote);
router.delete('/:id/remove-collaborator', VerifyToken, apiLimiter, noteController.removeCollaborator);
router.put('/:id/reminder', VerifyToken, apiLimiter, noteController.updateOrCreateReminder);
router.put('/:id/remove-reminder', VerifyToken, apiLimiter, noteController.removeReminder);

export default router;