import { Router } from 'express';
import { AuthController } from '../controllers/authController';
import { authenticateToken } from '../middlewares/auth';
import { validateRequest } from '../middlewares/validation';
import { authSchemas } from '../middlewares/validation';

const router = Router();

// Public routes
router.post('/register', validateRequest(authSchemas.register), AuthController.register);
router.post('/login', validateRequest(authSchemas.login), AuthController.login);

// Protected routes
router.get('/profile', authenticateToken, AuthController.getProfile);
router.put('/profile', authenticateToken, AuthController.updateProfile);
router.put('/change-password', authenticateToken, validateRequest(authSchemas.changePassword), AuthController.changePassword);
router.post('/refresh-token', authenticateToken, AuthController.refreshToken);

export default router;
