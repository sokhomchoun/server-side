import { Router } from 'express';
import SuperAdminRoutes from './modules/superAdmin';
import authRoutes from './modules/auth';
import roleRoutes from './modules/role';
import urlRoutes from './modules/url';
import contactRoutes from './modules/contact';
import noteRoutes from './modules/note';
import hasPermissionRoutes from './modules/hasPermission';
import ProductRutes from './modules/product';
import PipelineRoutes from './modules/pipelines';
import DealRoutes from './modules/deals';
import TaskRoutes from './modules/task';
import ProfileRotes from './modules/profile';
import otpRoutes from './modules/opt';

const router = Router();

router.use('/superAdmin', SuperAdminRoutes);
router.use('/auth', authRoutes); 
router.use('/role', roleRoutes);
router.use('/url', urlRoutes);
router.use('/contact',contactRoutes);
router.use('/notes', noteRoutes);
router.use('/haspermission', hasPermissionRoutes);
router.use('/product', ProductRutes);
router.use('/pipeline', PipelineRoutes);
router.use('/deal', DealRoutes);
router.use('/task', TaskRoutes);
router.use('/profile', ProfileRotes);
router.use('/otp', otpRoutes);

export default router;