import { Router } from 'express';
import VerifyToken from '../../middleware/AuthMiddleware';
import PipelinesController from '../../controllers/pipeline/pipelines.controller';
import { apiLimiter } from '../../middleware/apiLimiter';

const router = Router();

router.post('/stage', VerifyToken, apiLimiter, PipelinesController.addPipelineStage);
router.get('/stage/:id', VerifyToken, apiLimiter, PipelinesController.getPipelineStage);
router.put('/stage/:id', VerifyToken, apiLimiter, PipelinesController.updatePipelineStage);
router.delete('/stage/:id', VerifyToken, apiLimiter, PipelinesController.deletePipelineStage);
router.post('/order', VerifyToken, apiLimiter, PipelinesController.orderStage);

router.get('/:id', VerifyToken, apiLimiter, PipelinesController.index);
router.post('/', VerifyToken, apiLimiter, PipelinesController.store);
router.put('/:id', VerifyToken, apiLimiter, PipelinesController.update);
router.get('/pipeline-list/:id', apiLimiter, VerifyToken, PipelinesController.pipelineLists);
router.delete('/:id', VerifyToken, apiLimiter, PipelinesController.delete);

router.get('/product/:id', VerifyToken, apiLimiter, PipelinesController.getProduct);
router.get('/contact/:id', VerifyToken, apiLimiter, PipelinesController.getContact);

router.post('/invite-user', VerifyToken, apiLimiter, PipelinesController.inviteUser);
router.get('/get-invite-user/:id', VerifyToken, apiLimiter, PipelinesController.getUserInvite);
router.put('/update-invite-user/:id', VerifyToken, apiLimiter, PipelinesController.updateUserInvite);
router.delete('/delete-invite-user/:id', VerifyToken, apiLimiter, PipelinesController.deleteUserInvite);
router.put('/share/:id', VerifyToken, apiLimiter, PipelinesController.share);


export default router;