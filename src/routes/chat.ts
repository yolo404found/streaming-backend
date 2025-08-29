import { Router } from 'express';
import { ChatController } from '../controllers/chatController';
import { authenticateToken } from '../middlewares/auth';
import { validateRequest } from '../middlewares/validation';
import { messageSchemas } from '../middlewares/validation';

const router = Router();

// All chat routes require authentication
router.use(authenticateToken);

// Message routes
router.post('/send', validateRequest(messageSchemas.sendMessage), ChatController.sendMessage);
router.get('/conversations', ChatController.getConversations);
router.get('/conversation/:conversationId', ChatController.getConversationMessages);
router.put('/message/:messageId/status', ChatController.updateMessageStatus);
router.put('/message/:messageId', ChatController.editMessage);
router.delete('/message/:messageId', ChatController.deleteMessage);

// User management
router.post('/block/:userId', ChatController.blockUser);
router.delete('/block/:userId', ChatController.unblockUser);

export default router;
