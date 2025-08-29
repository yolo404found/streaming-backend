import { Server as SocketIOServer } from 'socket.io';
import { Server as HTTPServer } from 'http';
import jwt from 'jsonwebtoken';
import { AppDataSource } from './config/database';
import { User } from './models/User';
import { Stream } from './models/Stream';
import { Comment } from './models/Comment';
import { Message } from './models/Message';
import { Conversation } from './models/Conversation';

export interface AuthenticatedSocket {
  userId: string;
  user: User;
  joinedStreams: Set<string>;
  joinedChats: Set<string>;
}

export class SocketService {
  private io: SocketIOServer;
  private userSockets: Map<string, string> = new Map(); // userId -> socketId
  private streamRooms: Map<string, Set<string>> = new Map(); // streamId -> Set of socketIds
  private chatRooms: Map<string, Set<string>> = new Map(); // conversationId -> Set of socketIds

  constructor(server: HTTPServer) {
    this.io = new SocketIOServer(server, {
      cors: {
        origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:3000', 'http://localhost:3001'],
        credentials: true
      },
      transports: ['websocket', 'polling']
    });

    this.setupMiddleware();
    this.setupEventHandlers();
  }

  private setupMiddleware(): void {
    // Authentication middleware
    this.io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];
        
        if (!token) {
          return next(new Error('Authentication token required'));
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback-secret') as any;
        
        if (!decoded.userId) {
          return next(new Error('Invalid token format'));
        }

        // Get user from database
        const userRepository = AppDataSource.getRepository(User);
        const user = await userRepository.findOne({ 
          where: { id: decoded.userId, isActive: true } 
        });

        if (!user) {
          return next(new Error('User not found or inactive'));
        }

        // Attach user info to socket
        (socket as any).userId = user.id;
        (socket as any).user = user;
        (socket as any).joinedStreams = new Set();
        (socket as any).joinedChats = new Set();

        // Store socket mapping
        this.userSockets.set(user.id, socket.id);

        next();
      } catch (error) {
        next(new Error('Authentication failed'));
      }
    });
  }

  private setupEventHandlers(): void {
    this.io.on('connection', (socket: any) => {
      console.log(`User ${socket.user.username} connected: ${socket.id}`);

      // Handle stream joining
      socket.on('stream:join', async (data: { streamId: string }) => {
        try {
          const { streamId } = data;
          
          // Validate stream exists and is live
          const streamRepository = AppDataSource.getRepository(Stream);
          const stream = await streamRepository.findOne({
            where: { id: streamId }
          });

          if (!stream || !stream.isLive()) {
            socket.emit('stream:error', { message: 'Stream not found or not live' });
            return;
          }

          // Join stream room
          socket.join(`stream:${streamId}`);
          socket.joinedStreams.add(streamId);

          // Add to stream rooms map
          if (!this.streamRooms.has(streamId)) {
            this.streamRooms.set(streamId, new Set());
          }
          this.streamRooms.get(streamId)!.add(socket.id);

          // Notify others in the stream
          socket.to(`stream:${streamId}`).emit('stream:userJoined', {
            userId: socket.userId,
            username: socket.user.username,
            displayName: socket.user.displayName
          });

          socket.emit('stream:joined', { streamId, success: true });
        } catch (error) {
          console.error('Stream join error:', error);
          socket.emit('stream:error', { message: 'Failed to join stream' });
        }
      });

      // Handle stream leaving
      socket.on('stream:leave', (data: { streamId: string }) => {
        const { streamId } = data;
        
        socket.leave(`stream:${streamId}`);
        socket.joinedStreams.delete(streamId);

        // Remove from stream rooms map
        const streamRoom = this.streamRooms.get(streamId);
        if (streamRoom) {
          streamRoom.delete(socket.id);
          if (streamRoom.size === 0) {
            this.streamRooms.delete(streamId);
          }
        }

        // Notify others in the stream
        socket.to(`stream:${streamId}`).emit('stream:userLeft', {
          userId: socket.userId,
          username: socket.user.username
        });

        socket.emit('stream:left', { streamId, success: true });
      });

      // Handle live comments
      socket.on('comment:new', async (data: { streamId: string; message: string; parentCommentId?: string }) => {
        try {
          const { streamId, message, parentCommentId } = data;

          // Validate stream is live
          const streamRepository = AppDataSource.getRepository(Stream);
          const stream = await streamRepository.findOne({
            where: { id: streamId }
          });

          if (!stream || !stream.isLive()) {
            socket.emit('comment:error', { message: 'Stream not live' });
            return;
          }

          // Create comment in database
          const commentRepository = AppDataSource.getRepository(Comment);
          const comment = new Comment();
          comment.message = message;
          comment.type = parentCommentId ? 'reply' : 'comment';
          comment.userId = socket.userId;
          comment.streamId = streamId;
          comment.parentCommentId = parentCommentId;
          comment.userAgent = socket.handshake.headers['user-agent'] || '';
          comment.ipAddress = socket.handshake.address || '';

          await commentRepository.save(comment);

          // Update stream comment count
          stream.commentCount++;
          await streamRepository.save(stream);

          // Get comment with user info
          const commentWithUser = await commentRepository.findOne({
            where: { id: comment.id },
            relations: ['user']
          });

          // Broadcast to all users in the stream
          this.io.to(`stream:${streamId}`).emit('comment:new', {
            comment: commentWithUser,
            streamId
          });

        } catch (error) {
          console.error('Comment creation error:', error);
          socket.emit('comment:error', { message: 'Failed to post comment' });
        }
      });

      // Handle chat joining
      socket.on('chat:join', async (data: { conversationId: string }) => {
        try {
          const { conversationId } = data;

          // Validate conversation access
          const conversationRepository = AppDataSource.getRepository(Conversation);
          const conversation = await conversationRepository.findOne({
            where: { id: conversationId }
          });

          if (!conversation || !conversation.canUserAccess(socket.userId)) {
            socket.emit('chat:error', { message: 'Conversation not found or access denied' });
            return;
          }

          // Join chat room
          socket.join(`chat:${conversationId}`);
          socket.joinedChats.add(conversationId);

          // Add to chat rooms map
          if (!this.chatRooms.has(conversationId)) {
            this.chatRooms.set(conversationId, new Set());
          }
          this.chatRooms.get(conversationId)!.add(socket.id);

          socket.emit('chat:joined', { conversationId, success: true });
        } catch (error) {
          console.error('Chat join error:', error);
          socket.emit('chat:error', { message: 'Failed to join chat' });
        }
      });

      // Handle chat leaving
      socket.on('chat:leave', (data: { conversationId: string }) => {
        const { conversationId } = data;
        
        socket.leave(`chat:${conversationId}`);
        socket.joinedChats.delete(conversationId);

        // Remove from chat rooms map
        const chatRoom = this.chatRooms.get(conversationId);
        if (chatRoom) {
          chatRoom.delete(socket.id);
          if (chatRoom.size === 0) {
            this.chatRooms.delete(conversationId);
          }
        }

        socket.emit('chat:left', { conversationId, success: true });
      });

      // Handle new chat messages
      socket.on('chat:newMessage', async (data: { receiverId: string; content: string; type?: string }) => {
        try {
          const { receiverId, content, type = 'text' } = data;

          // Validate receiver exists
          const userRepository = AppDataSource.getRepository(User);
          const receiver = await userRepository.findOne({
            where: { id: receiverId, isActive: true }
          });

          if (!receiver) {
            socket.emit('chat:error', { message: 'Receiver not found' });
            return;
          }

          // Find or create conversation
          const conversationRepository = AppDataSource.getRepository(Conversation);
          let conversation = await conversationRepository.findOne({
            where: [
              { user1Id: socket.userId, user2Id: receiverId },
              { user1Id: receiverId, user2Id: socket.userId }
            ]
          });

          if (!conversation) {
            conversation = new Conversation();
            conversation.user1Id = socket.userId;
            conversation.user2Id = receiverId;
            conversation.type = 'direct';
            await conversationRepository.save(conversation);
          }

          // Check if conversation is blocked
          if (conversation.isBlocked()) {
            socket.emit('chat:error', { message: 'Cannot send message to this user' });
            return;
          }

          // Create message in database
          const messageRepository = AppDataSource.getRepository(Message);
          const message = new Message();
          message.content = content;
          message.type = type as any;
          message.senderId = socket.userId;
          message.receiverId = receiverId;
          message.conversationId = conversation.id;
          message.userAgent = socket.handshake.headers['user-agent'] || '';
          message.ipAddress = socket.handshake.address || '';

          await messageRepository.save(message);

          // Update conversation
          conversation.updateLastMessage(message);
          conversation.incrementUnreadCount(receiverId);
          await conversationRepository.save(conversation);

          // Get message with sender info
          const messageWithSender = await messageRepository.findOne({
            where: { id: message.id },
            relations: ['sender']
          });

          // Send to receiver if online
          const receiverSocketId = this.userSockets.get(receiverId);
          if (receiverSocketId) {
            this.io.to(receiverSocketId).emit('chat:newMessage', {
              message: messageWithSender,
              conversationId: conversation.id
            });
          }

          // Send confirmation to sender
          socket.emit('chat:messageSent', {
            message: messageWithSender,
            conversationId: conversation.id
          });

        } catch (error) {
          console.error('Chat message error:', error);
          socket.emit('chat:error', { message: 'Failed to send message' });
        }
      });

      // Handle typing indicators
      socket.on('chat:typing', (data: { conversationId: string; isTyping: boolean }) => {
        const { conversationId, isTyping } = data;
        
        // Broadcast to other users in the conversation
        socket.to(`chat:${conversationId}`).emit('chat:userTyping', {
          userId: socket.userId,
          username: socket.user.username,
          isTyping
        });
      });

      // Handle disconnection
      socket.on('disconnect', () => {
        console.log(`User ${socket.user?.username} disconnected: ${socket.id}`);

        // Remove from user sockets map
        this.userSockets.delete(socket.userId);

        // Remove from all stream rooms
        socket.joinedStreams.forEach((streamId: string) => {
          const streamRoom = this.streamRooms.get(streamId);
          if (streamRoom) {
            streamRoom.delete(socket.id);
            if (streamRoom.size === 0) {
              this.streamRooms.delete(streamId);
            }
          }

          // Notify others in the stream
          socket.to(`stream:${streamId}`).emit('stream:userLeft', {
            userId: socket.userId,
            username: socket.user?.username
          });
        });

        // Remove from all chat rooms
        socket.joinedChats.forEach((conversationId: string) => {
          const chatRoom = this.chatRooms.get(conversationId);
          if (chatRoom) {
            chatRoom.delete(socket.id);
            if (chatRoom.size === 0) {
              this.chatRooms.delete(conversationId);
            }
          }
        });
      });
    });
  }

  // Public methods for external use
  public broadcastToStream(streamId: string, event: string, data: any): void {
    this.io.to(`stream:${streamId}`).emit(event, data);
  }

  public broadcastToUser(userId: string, event: string, data: any): void {
    const socketId = this.userSockets.get(userId);
    if (socketId) {
      this.io.to(socketId).emit(event, data);
    }
  }

  public broadcastToChat(conversationId: string, event: string, data: any): void {
    this.io.to(`chat:${conversationId}`).emit(event, data);
  }

  public getConnectedUsers(): number {
    return this.userSockets.size;
  }

  public getStreamViewers(streamId: string): number {
    const streamRoom = this.streamRooms.get(streamId);
    return streamRoom ? streamRoom.size : 0;
  }
}
