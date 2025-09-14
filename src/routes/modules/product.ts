import { Router } from 'express';
import ProductController from '../../controllers/product/product.controller';
import VerifyToken from '../../middleware/AuthMiddleware';
import multer from 'multer';
import { apiLimiter } from '../../middleware/apiLimiter';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

// categories
router.post('/category', VerifyToken, apiLimiter, ProductController.createCategory);
router.get('/category/:id', VerifyToken, apiLimiter, ProductController.getCategory);
router.put('/category/:id', VerifyToken, apiLimiter, ProductController.updateCategory);
router.delete('/category/:id', VerifyToken, apiLimiter, ProductController.deleteCategory);

// product
router.get('/:id', VerifyToken, apiLimiter, ProductController.index);
router.post('/',VerifyToken, apiLimiter, upload.fields([{ name: 'attachments', maxCount: 20 },{ name: 'thumbnails', maxCount: 20 }]), ProductController.store);
router.put('/:id',VerifyToken, apiLimiter, upload.fields([{ name: 'attachments', maxCount: 20 },{ name: 'thumbnails', maxCount: 20 }]), ProductController.update);
router.delete('/:id', VerifyToken, apiLimiter, ProductController.delete);
router.delete('/delete-attachment/:id', VerifyToken, apiLimiter, ProductController.deleteAttachment);
router.delete('/remove-thumbnail/:id', apiLimiter, VerifyToken, ProductController.removeThumbnail);

// archive product
router.put('/archive/:id', VerifyToken, apiLimiter, ProductController.archiveProduct)
router.get('/view-archive/:id', VerifyToken, apiLimiter, ProductController.viewArchive);
router.put('/restore-archive/:id', VerifyToken, apiLimiter, ProductController.restoreArchive);


export default router;


