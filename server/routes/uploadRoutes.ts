import { Router } from 'express';
import { upload, processPdf, cancelProcessing } from '../controllers/uploadController';
import { requireAuth } from '../utils/requireAuth';

const router = Router();

// Login required (checked before multer buffers the file): each upload starts paid AI processing.
router.post('/process-pdf', requireAuth, upload.single('file'), processPdf);
router.post('/cancel-processing', cancelProcessing);

export default router; 