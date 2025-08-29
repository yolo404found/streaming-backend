import { Router } from 'express';
import { CommentController } from '../controllers/commentController';
import { authenticateToken, optionalAuth } from '../middlewares/auth';
import { validateRequest } from '../middlewares/validation';
import { commentSchemas } from '../middlewares/validation';

const router = Router();

// Public routes (with optional auth for user info)
router.get('/stream/:streamId', optionalAuth, CommentController.getStreamComments);
router.get('/:commentId/replies', optionalAuth, CommentController.getCommentReplies);

// Protected routes
router.post('/', authenticateToken, validateRequest(commentSchemas.createComment), CommentController.createComment);
router.put('/:commentId', authenticateToken, validateRequest(commentSchemas.updateComment), CommentController.updateComment);
router.delete('/:commentId', authenticateToken, CommentController.deleteComment);
router.post('/:commentId/like', authenticateToken, CommentController.likeComment);
router.delete('/:commentId/like', authenticateToken, CommentController.unlikeComment);

export default router;
