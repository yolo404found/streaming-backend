import { Request, Response } from 'express';
import { AppDataSource } from '../config/database';
import { Comment, CommentType } from '../models/Comment';
import { Stream, StreamStatus } from '../models/Stream';
import { User } from '../models/User';
import { AuthenticatedRequest } from '../middlewares/auth';

export class CommentController {
  private static commentRepository = AppDataSource.getRepository(Comment);
  private static streamRepository = AppDataSource.getRepository(Stream);
  private static userRepository = AppDataSource.getRepository(User);

  static async createComment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { streamId, message, parentCommentId } = req.body;

      // Validate stream exists and is live
      const stream = await this.streamRepository.findOne({
        where: { id: streamId }
      });

      if (!stream) {
        res.status(404).json({
          success: false,
          message: 'Stream not found'
        });
        return;
      }

      if (!stream.isLive()) {
        res.status(400).json({
          success: false,
          message: 'Comments can only be posted on live streams'
        });
        return;
      }

      // Check if parent comment exists (for replies)
      let parentComment: Comment | null = null;
      if (parentCommentId) {
        parentComment = await this.commentRepository.findOne({
          where: { id: parentCommentId, streamId }
        });

        if (!parentComment) {
          res.status(404).json({
            success: false,
            message: 'Parent comment not found'
          });
          return;
        }
      }

      // Create comment
      const comment = new Comment();
      comment.message = message;
      comment.type = parentCommentId ? CommentType.REPLY : CommentType.COMMENT;
      comment.userId = req.user.id;
      comment.streamId = streamId;
      comment.parentCommentId = parentCommentId;
      comment.userAgent = req.headers['user-agent'] || '';
      comment.ipAddress = req.ip || '';

      await this.commentRepository.save(comment);

      // Update stream comment count
      stream.commentCount++;
      await this.streamRepository.save(stream);

      // Update parent comment reply count if it's a reply
      if (parentComment) {
        parentComment.incrementReplyCount();
        await this.commentRepository.save(parentComment);
      }

      // Get comment with user info
      const commentWithUser = await this.commentRepository.findOne({
        where: { id: comment.id },
        relations: ['user']
      });

      res.status(201).json({
        success: true,
        message: 'Comment posted successfully',
        data: {
          comment: commentWithUser
        }
      });
    } catch (error) {
      console.error('Create comment error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async getStreamComments(req: Request, res: Response): Promise<void> {
    try {
      const { streamId } = req.params;
      const { page = 1, limit = 50, parentCommentId } = req.query;

      const pageNum = parseInt(page as string);
      const limitNum = parseInt(limit as string);
      const offset = (pageNum - 1) * limitNum;

      // Build query
      const queryBuilder = this.commentRepository.createQueryBuilder('comment')
        .leftJoinAndSelect('comment.user', 'user')
        .leftJoinAndSelect('comment.replies', 'replies')
        .leftJoinAndSelect('replies.user', 'replyUser')
        .where('comment.streamId = :streamId', { streamId })
        .andWhere('comment.isDeleted = :isDeleted', { isDeleted: false });

      if (parentCommentId) {
        queryBuilder.andWhere('comment.parentCommentId = :parentCommentId', { parentCommentId });
      } else {
        queryBuilder.andWhere('comment.parentCommentId IS NULL'); // Only top-level comments
      }

      queryBuilder
        .orderBy('comment.createdAt', 'ASC')
        .skip(offset)
        .take(limitNum);

      const [comments, total] = await queryBuilder.getManyAndCount();

      // Remove sensitive user information
      const sanitizedComments = comments.map(comment => {
        const { password: _, ...userWithoutPassword } = comment.user;
        return {
          ...comment,
          user: userWithoutPassword
        };
      });

      res.json({
        success: true,
        data: {
          comments: sanitizedComments,
          pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            pages: Math.ceil(total / limitNum)
          }
        }
      });
    } catch (error) {
      console.error('Get stream comments error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async updateComment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { commentId } = req.params;
      const { message } = req.body;

      const comment = await this.commentRepository.findOne({
        where: { id: commentId, userId: req.user.id }
      });

      if (!comment) {
        res.status(404).json({
          success: false,
          message: 'Comment not found or access denied'
        });
        return;
      }

      if (!comment.canEdit()) {
        res.status(400).json({
          success: false,
          message: 'Comment cannot be edited'
        });
        return;
      }

      comment.edit(message);
      await this.commentRepository.save(comment);

      res.json({
        success: true,
        message: 'Comment updated successfully',
        data: {
          comment: {
            id: comment.id,
            message: comment.message,
            isEdited: comment.isEdited,
            editedAt: comment.editedAt
          }
        }
      });
    } catch (error) {
      console.error('Update comment error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async deleteComment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { commentId } = req.params;

      const comment = await this.commentRepository.findOne({
        where: { id: commentId },
        relations: ['stream']
      });

      if (!comment) {
        res.status(404).json({
          success: false,
          message: 'Comment not found'
        });
        return;
      }

      // Check if user can delete (owner or moderator/admin)
      const canDelete = comment.userId === req.user.id || 
                       req.user.isModerator() || 
                       req.user.isAdmin();

      if (!canDelete) {
        res.status(403).json({
          success: false,
          message: 'Access denied'
        });
        return;
      }

      if (!comment.canDelete()) {
        res.status(400).json({
          success: false,
          message: 'Comment cannot be deleted'
        });
        return;
      }

      // Soft delete
      comment.softDelete(req.user.isModerator() || req.user.isAdmin() ? 'Moderated' : 'User deleted');
      await this.commentRepository.save(comment);

      // Update stream comment count
      if (comment.stream) {
        comment.stream.commentCount = Math.max(0, comment.stream.commentCount - 1);
        await this.streamRepository.save(comment.stream);
      }

      res.json({
        success: true,
        message: 'Comment deleted successfully'
      });
    } catch (error) {
      console.error('Delete comment error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async likeComment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { commentId } = req.params;

      const comment = await this.commentRepository.findOne({
        where: { id: commentId }
      });

      if (!comment) {
        res.status(404).json({
          success: false,
          message: 'Comment not found'
        });
        return;
      }

      if (comment.isDeleted) {
        res.status(400).json({
          success: false,
          message: 'Cannot like deleted comment'
        });
        return;
      }

      comment.incrementLikeCount();
      await this.commentRepository.save(comment);

      res.json({
        success: true,
        message: 'Comment liked successfully',
        data: {
          likeCount: comment.likeCount
        }
      });
    } catch (error) {
      console.error('Like comment error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async unlikeComment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { commentId } = req.params;

      const comment = await this.commentRepository.findOne({
        where: { id: commentId }
      });

      if (!comment) {
        res.status(404).json({
          success: false,
          message: 'Comment not found'
        });
        return;
      }

      comment.decrementLikeCount();
      await this.commentRepository.save(comment);

      res.json({
        success: true,
        message: 'Comment unliked successfully',
        data: {
          likeCount: comment.likeCount
        }
      });
    } catch (error) {
      console.error('Unlike comment error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async getCommentReplies(req: Request, res: Response): Promise<void> {
    try {
      const { commentId } = req.params;
      const { page = 1, limit = 20 } = req.query;

      const pageNum = parseInt(page as string);
      const limitNum = parseInt(limit as string);
      const offset = (pageNum - 1) * limitNum;

      const [replies, total] = await this.commentRepository.findAndCount({
        where: { 
          parentCommentId: commentId,
          isDeleted: false
        },
        relations: ['user'],
        order: { createdAt: 'ASC' },
        skip: offset,
        take: limitNum
      });

      // Remove sensitive user information
      const sanitizedReplies = replies.map(reply => {
        const { password: _, ...userWithoutPassword } = reply.user;
        return {
          ...reply,
          user: userWithoutPassword
        };
      });

      res.json({
        success: true,
        data: {
          replies: sanitizedReplies,
          pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            pages: Math.ceil(total / limitNum)
          }
        }
      });
    } catch (error) {
      console.error('Get comment replies error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }
}
