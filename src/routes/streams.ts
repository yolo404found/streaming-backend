import { Router } from 'express';
import { StreamController } from '../controllers/streamController';
import { authenticateToken, requireStreamer } from '../middlewares/auth';
import { validateRequest } from '../middlewares/validation';
import { streamSchemas } from '../middlewares/validation';

const router = Router();

// Public routes
router.get('/', StreamController.listStreams);
router.get('/:streamId', StreamController.getStream);

// Protected routes
router.post('/', authenticateToken, requireStreamer, validateRequest(streamSchemas.createStream), StreamController.createStream);
router.put('/:streamId/start', authenticateToken, requireStreamer, StreamController.startStream);
router.put('/:streamId/end', authenticateToken, requireStreamer, StreamController.endStream);
router.put('/:streamId', authenticateToken, requireStreamer, validateRequest(streamSchemas.updateStream), StreamController.updateStream);
router.delete('/:streamId', authenticateToken, requireStreamer, StreamController.deleteStream);

// Viewer count update (can be called by streaming client)
router.put('/:streamId/viewer-count', StreamController.updateViewerCount);

export default router;
