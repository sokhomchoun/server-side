import { Router } from 'express';
import RoleController from '../../controllers/role/role.controller';
import VerifyToken from '../../middleware/AuthMiddleware';
import { apiLimiter } from '../../middleware/apiLimiter';

const router = Router();

router.get('/', VerifyToken, apiLimiter, RoleController.index);
router.post('/', VerifyToken, apiLimiter, RoleController.store);
router.put('/:id', VerifyToken, apiLimiter, RoleController.update);
router.delete('/:id', VerifyToken, apiLimiter, RoleController.delete);
router.get('/user', VerifyToken, apiLimiter, RoleController.getRoleUsers);
router.post('/create/user', VerifyToken, apiLimiter, RoleController.createRoleUsers);
router.get('/get-permission', VerifyToken, apiLimiter, RoleController.getPermission);
router.put('/update-user/:id', VerifyToken, apiLimiter, RoleController.updateUsers);
router.delete('/user-delete/:id', VerifyToken, apiLimiter, RoleController.deleteUser);


export default router;