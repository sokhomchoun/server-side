import { Router } from 'express';
import VerifyToken from '../../middleware/AuthMiddleware';
import { apiLimiter } from '../../middleware/apiLimiter';
import taskController from '../../controllers/task/task.controller';

const router = Router();

router.post('/monthly-note', VerifyToken, apiLimiter, taskController.createOrUpdateMonthlyNote);
router.get('/monthly-note', VerifyToken, apiLimiter, taskController.getMonthlyNote);
router.post('/board-column', VerifyToken, apiLimiter, taskController.createBoard);
router.get('/board-column', VerifyToken, apiLimiter, taskController.getBoard);
router.put('/board-column/:id', VerifyToken, apiLimiter, taskController.updateBoard);
router.put('/board-column/:id/position', VerifyToken, apiLimiter, taskController.updatePositionBoard);
router.delete('/board-column/:id', VerifyToken, apiLimiter, taskController.deleteBoard);

router.post('/', VerifyToken, apiLimiter, taskController.createTask);
router.get('/', VerifyToken, apiLimiter, taskController.getTasks);
router.put('/:id', VerifyToken, apiLimiter, taskController.updateTask);
router.put('/:id/status', VerifyToken, apiLimiter, taskController.updateStatus);
router.delete('/:id', VerifyToken, apiLimiter, taskController.deleteTask);
router.put('/:id/toggle-status', VerifyToken, apiLimiter, taskController.updateStatusTask);

//get user by domain
router.get('/collaborators', VerifyToken, apiLimiter, taskController.getCollaborators);

export default router;