import { Router } from 'express';
import { AgoraController } from '../controllers/agoraController';
import { authenticateToken } from '../middlewares/auth';
import { validateRequest } from '../middlewares/validation';
import { agoraSchemas } from '../middlewares/validation';

const router = Router();

// Public routes
router.get('/streams/active', AgoraController.getActiveStreams);
router.get('/stream/:channelName', AgoraController.getStreamInfo);

// Protected routes
router.post('/token', authenticateToken, validateRequest(agoraSchemas.generateToken), AgoraController.generateToken);
router.post('/token/validate', AgoraController.validateToken);
router.get('/stream/:streamId/stats', authenticateToken, AgoraController.getStreamStats);

export default router;
