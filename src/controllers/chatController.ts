import { Request, Response } from 'express';
import { AppDataSource } from '../config/database';
import { Message, MessageType, MessageStatus } from '../models/Message';
import { Conversation, ConversationStatus } from '../models/Conversation';
import { User } from '../models/User';
import { AuthenticatedRequest } from '../middlewares/auth';

export class ChatController {
  private static messageRepository = AppDataSource.getRepository(Message);
  private static conversationRepository = AppDataSource.getRepository(Conversation);
  private static userRepository = AppDataSource.getRepository(User);

  static async sendMessage(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { receiverId, content, type = 'text', fileUrl, fileName, fileType, fileSize, replyToMessageId } = req.body;

      // Validate receiver exists
      const receiver = await this.userRepository.findOne({
        where: { id: receiverId, isActive: true }
      });

      if (!receiver) {
        res.status(404).json({
          success: false,
          message: 'Receiver not found or inactive'
        });
        return;
      }

      // Prevent self-messaging
      if (receiverId === req.user.id) {
        res.status(400).json({
          success: false,
          message: 'Cannot send message to yourself'
        });
        return;
      }

      // Find or create conversation
      let conversation = await this.conversationRepository.findOne({
        where: [
          { user1Id: req.user.id, user2Id: receiverId },
          { user1Id: receiverId, user2Id: req.user.id }
        ]
      });

      if (!conversation) {
        conversation = new Conversation();
        conversation.user1Id = req.user.id;
        conversation.user2Id = receiverId;
        conversation.type = 'direct';
        await this.conversationRepository.save(conversation);
      }

      // Check if conversation is blocked
      if (conversation.isBlocked()) {
        res.status(403).json({
          success: false,
          message: 'Cannot send message to this user'
        });
        return;
      }

      // Validate reply message if provided
      let replyToMessage: Message | null = null;
      if (replyToMessageId) {
        replyToMessage = await this.messageRepository.findOne({
          where: { id: replyToMessageId, conversationId: conversation.id }
        });

        if (!replyToMessage) {
          res.status(404).json({
            success: false,
            message: 'Reply message not found'
          });
          return;
        }
      }

      // Create message
      const message = new Message();
      message.content = content;
      message.type = type as MessageType;
      message.senderId = req.user.id;
      message.receiverId = receiverId;
      message.conversationId = conversation.id;
      message.fileUrl = fileUrl;
      message.fileName = fileName;
      message.fileType = fileType;
      message.fileSize = fileSize;
      message.replyToMessageId = replyToMessageId;
      message.replyToMessage = replyToMessage ? replyToMessage.content?.substring(0, 100) : undefined;
      message.userAgent = req.headers['user-agent'] || '';
      message.ipAddress = req.ip || '';

      await this.messageRepository.save(message);

      // Update conversation
      conversation.updateLastMessage(message);
      conversation.incrementUnreadCount(receiverId);
      await this.conversationRepository.save(conversation);

      // Get message with sender info
      const messageWithSender = await this.messageRepository.findOne({
        where: { id: message.id },
        relations: ['sender']
      });

      res.status(201).json({
        success: true,
        message: 'Message sent successfully',
        data: {
          message: messageWithSender,
          conversationId: conversation.id
        }
      });
    } catch (error) {
      console.error('Send message error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async getConversations(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { page = 1, limit = 20 } = req.query;
      const pageNum = parseInt(page as string);
      const limitNum = parseInt(limit as string);
      const offset = (pageNum - 1) * limitNum;

      const [conversations, total] = await this.conversationRepository.findAndCount({
        where: [
          { user1Id: req.user.id },
          { user2Id: req.user.id }
        ],
        relations: ['user1', 'user2'],
        order: { lastMessageAt: 'DESC' },
        skip: offset,
        take: limitNum
      });

      // Process conversations
      const processedConversations = conversations.map(conv => {
        const otherUser = conv.user1Id === req.user!.id ? conv.user2 : conv.user1;
        const { password: _, ...userWithoutPassword } = otherUser;
        
        return {
          id: conv.id,
          type: conv.type,
          status: conv.status,
          otherUser: userWithoutPassword,
          lastMessage: conv.lastMessagePreview,
          lastMessageAt: conv.lastMessageAt,
          unreadCount: conv.getUnreadCount(req.user!.id),
          isPinned: conv.isPinnedByUser(req.user!.id),
          isMuted: conv.isMutedByUser(req.user!.id),
          isArchived: conv.isArchivedByUser(req.user!.id)
        };
      });

      res.json({
        success: true,
        data: {
          conversations: processedConversations,
          pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            pages: Math.ceil(total / limitNum)
          }
        }
      });
    } catch (error) {
      console.error('Get conversations error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async getConversationMessages(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { conversationId } = req.params;
      const { page = 1, limit = 50 } = req.query;

      const pageNum = parseInt(page as string);
      const limitNum = parseInt(limit as string);
      const offset = (pageNum - 1) * limitNum;

      // Verify conversation access
      const conversation = await this.conversationRepository.findOne({
        where: { id: conversationId }
      });

      if (!conversation || !conversation.canUserAccess(req.user.id)) {
        res.status(404).json({
          success: false,
          message: 'Conversation not found or access denied'
        });
        return;
      }

      // Get messages
      const [messages, total] = await this.messageRepository.findAndCount({
        where: { conversationId },
        relations: ['sender', 'receiver'],
        order: { createdAt: 'DESC' },
        skip: offset,
        take: limitNum
      });

      // Mark messages as read if they're from the other user
      const unreadMessages = messages.filter(msg => 
        msg.receiverId === req.user!.id && msg.status !== MessageStatus.READ
      );

      if (unreadMessages.length > 0) {
        unreadMessages.forEach(msg => msg.markAsRead());
        await this.messageRepository.save(unreadMessages);

        // Reset unread count
        conversation.resetUnreadCount(req.user.id);
        await this.conversationRepository.save(conversation);
      }

      // Remove sensitive user information
      const sanitizedMessages = messages.map(msg => {
        const { password: senderPassword, ...senderWithoutPassword } = msg.sender;
        const { password: receiverPassword, ...receiverWithoutPassword } = msg.receiver;
        
        return {
          ...msg,
          sender: senderWithoutPassword,
          receiver: receiverWithoutPassword
        };
      });

      res.json({
        success: true,
        data: {
          messages: sanitizedMessages.reverse(), // Show oldest first
          pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            pages: Math.ceil(total / limitNum)
          }
        }
      });
    } catch (error) {
      console.error('Get conversation messages error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async updateMessageStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { messageId } = req.params;
      const { status } = req.body;

      const message = await this.messageRepository.findOne({
        where: { id: messageId, receiverId: req.user.id }
      });

      if (!message) {
        res.status(404).json({
          success: false,
          message: 'Message not found or access denied'
        });
        return;
      }

      // Update status
      switch (status) {
        case 'delivered':
          message.markAsDelivered();
          break;
        case 'read':
          message.markAsRead();
          break;
        default:
          res.status(400).json({
            success: false,
            message: 'Invalid status'
          });
          return;
      }

      await this.messageRepository.save(message);

      res.json({
        success: true,
        message: 'Message status updated successfully',
        data: {
          messageId: message.id,
          status: message.status
        }
      });
    } catch (error) {
      console.error('Update message status error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async deleteMessage(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { messageId } = req.params;

      const message = await this.messageRepository.findOne({
        where: { id: messageId, senderId: req.user.id }
      });

      if (!message) {
        res.status(404).json({
          success: false,
          message: 'Message not found or access denied'
        });
        return;
      }

      if (!message.canDelete()) {
        res.status(400).json({
          success: false,
          message: 'Message cannot be deleted'
        });
        return;
      }

      message.softDelete('User deleted');
      await this.messageRepository.save(message);

      res.json({
        success: true,
        message: 'Message deleted successfully'
      });
    } catch (error) {
      console.error('Delete message error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async editMessage(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { messageId } = req.params;
      const { content } = req.body;

      const message = await this.messageRepository.findOne({
        where: { id: messageId, senderId: req.user.id }
      });

      if (!message) {
        res.status(404).json({
          success: false,
          message: 'Message not found or access denied'
        });
        return;
      }

      if (!message.canEdit()) {
        res.status(400).json({
          success: false,
          message: 'Message cannot be edited'
        });
        return;
      }

      message.edit(content);
      await this.messageRepository.save(message);

      res.json({
        success: true,
        message: 'Message edited successfully',
        data: {
          messageId: message.id,
          content: message.content,
          isEdited: message.isEdited,
          editedAt: message.editedAt
        }
      });
    } catch (error) {
      console.error('Edit message error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async blockUser(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { userId } = req.params;
      const { reason } = req.body;

      // Find conversation
      const conversation = await this.conversationRepository.findOne({
        where: [
          { user1Id: req.user.id, user2Id: userId },
          { user1Id: userId, user2Id: req.user.id }
        ]
      });

      if (!conversation) {
        res.status(404).json({
          success: false,
          message: 'Conversation not found'
        });
        return;
      }

      conversation.status = ConversationStatus.BLOCKED;
      conversation.blockedAt = new Date();
      conversation.blockReason = reason || 'User blocked';
      conversation.blockedBy = req.user.id;

      await this.conversationRepository.save(conversation);

      res.json({
        success: true,
        message: 'User blocked successfully'
      });
    } catch (error) {
      console.error('Block user error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async unblockUser(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { userId } = req.params;

      const conversation = await this.conversationRepository.findOne({
        where: [
          { user1Id: req.user.id, user2Id: userId },
          { user1Id: userId, user2Id: req.user.id }
        ]
      });

      if (!conversation) {
        res.status(404).json({
          success: false,
          message: 'Conversation not found'
        });
        return;
      }

      if (conversation.blockedBy !== req.user.id) {
        res.status(403).json({
          success: false,
          message: 'Only the user who blocked can unblock'
        });
        return;
      }

      conversation.status = ConversationStatus.ACTIVE;
      conversation.blockedAt = null;
      conversation.blockReason = null;
      conversation.blockedBy = null;

      await this.conversationRepository.save(conversation);

      res.json({
        success: true,
        message: 'User unblocked successfully'
      });
    } catch (error) {
      console.error('Unblock user error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }
}
