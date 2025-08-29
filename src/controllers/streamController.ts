import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { AppDataSource } from '../config/database';
import { Stream, StreamStatus } from '../models/Stream';
import { User } from '../models/User';
import { AuthenticatedRequest } from '../middlewares/auth';
import { AgoraService } from '../config/agora';

export class StreamController {
  private static streamRepository = AppDataSource.getRepository(Stream);
  private static userRepository = AppDataSource.getRepository(User);

  static async createStream(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      if (!req.user.canStartStream()) {
        res.status(403).json({
          success: false,
          message: 'Only streamers can create streams'
        });
        return;
      }

      const { title, description, category, tags, isPrivate, isAgeRestricted, scheduledStartTime } = req.body;

      // Generate unique channel name
      const channelName = `${req.user.username}-${uuidv4().substring(0, 8)}`;
      const streamKey = uuidv4();

      const stream = new Stream();
      stream.channelName = channelName;
      stream.title = title;
      stream.description = description;
      stream.category = category;
      stream.tags = tags;
      stream.isPrivate = isPrivate || false;
      stream.isAgeRestricted = isAgeRestricted || false;
      stream.scheduledStartTime = scheduledStartTime ? new Date(scheduledStartTime) : undefined;
      stream.streamerId = req.user.id;
      stream.streamKey = streamKey;

      await this.streamRepository.save(stream);

      // Update user stats
      req.user.totalStreams++;
      await this.userRepository.save(req.user);

      res.status(201).json({
        success: true,
        message: 'Stream created successfully',
        data: {
          stream: {
            id: stream.id,
            channelName: stream.channelName,
            title: stream.title,
            status: stream.status,
            streamKey: stream.streamKey,
            scheduledStartTime: stream.scheduledStartTime
          }
        }
      });
    } catch (error) {
      console.error('Create stream error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async startStream(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { streamId } = req.params;

      const stream = await this.streamRepository.findOne({
        where: { id: streamId, streamerId: req.user.id }
      });

      if (!stream) {
        res.status(404).json({
          success: false,
          message: 'Stream not found or access denied'
        });
        return;
      }

      if (stream.status !== StreamStatus.SCHEDULED) {
        res.status(400).json({
          success: false,
          message: 'Stream cannot be started'
        });
        return;
      }

      // Start the stream
      stream.startStream();
      await this.streamRepository.save(stream);

      res.json({
        success: true,
        message: 'Stream started successfully',
        data: {
          stream: {
            id: stream.id,
            channelName: stream.channelName,
            status: stream.status,
            actualStartTime: stream.actualStartTime
          }
        }
      });
    } catch (error) {
      console.error('Start stream error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async endStream(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { streamId } = req.params;

      const stream = await this.streamRepository.findOne({
        where: { id: streamId, streamerId: req.user.id }
      });

      if (!stream) {
        res.status(404).json({
          success: false,
          message: 'Stream not found or access denied'
        });
        return;
      }

      if (stream.status !== StreamStatus.LIVE) {
        res.status(400).json({
          success: false,
          message: 'Stream is not live'
        });
        return;
      }

      // End the stream
      stream.endStream();
      await this.streamRepository.save(stream);

      // Update user stats
      const duration = stream.getDurationInMinutes();
      req.user.totalStreamTime += duration;
      await this.userRepository.save(req.user);

      res.json({
        success: true,
        message: 'Stream ended successfully',
        data: {
          stream: {
            id: stream.id,
            status: stream.status,
            endTime: stream.endTime,
            duration: stream.duration
          }
        }
      });
    } catch (error) {
      console.error('End stream error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async getStream(req: Request, res: Response): Promise<void> {
    try {
      const { streamId } = req.params;

      const stream = await this.streamRepository.findOne({
        where: { id: streamId },
        relations: ['streamer', 'comments']
      });

      if (!stream) {
        res.status(404).json({
          success: false,
          message: 'Stream not found'
        });
        return;
      }

      // Remove sensitive information
      const { streamKey, ...publicStream } = stream;

      res.json({
        success: true,
        data: {
          stream: publicStream
        }
      });
    } catch (error) {
      console.error('Get stream error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async listStreams(req: Request, res: Response): Promise<void> {
    try {
      const { 
        status = 'live', 
        category, 
        page = 1, 
        limit = 20,
        sortBy = 'createdAt',
        sortOrder = 'DESC'
      } = req.query;

      const pageNum = parseInt(page as string);
      const limitNum = parseInt(limit as string);
      const offset = (pageNum - 1) * limitNum;

      // Build query
      const queryBuilder = this.streamRepository.createQueryBuilder('stream')
        .leftJoinAndSelect('stream.streamer', 'streamer')
        .where('stream.status = :status', { status });

      if (category) {
        queryBuilder.andWhere('stream.category = :category', { category });
      }

      // Add sorting
      const validSortFields = ['createdAt', 'viewerCount', 'likeCount', 'title'];
      const validSortOrders = ['ASC', 'DESC'];
      
      const sortField = validSortFields.includes(sortBy as string) ? sortBy : 'createdAt';
      const sortDirection = validSortOrders.includes(sortOrder as string) ? sortOrder : 'DESC';
      
      queryBuilder.orderBy(`stream.${sortField}`, sortDirection as 'ASC' | 'DESC');

      // Add pagination
      queryBuilder.skip(offset).take(limitNum);

      const [streams, total] = await queryBuilder.getManyAndCount();

      // Remove sensitive information
      const publicStreams = streams.map(stream => {
        const { streamKey, ...publicStream } = stream;
        return publicStream;
      });

      res.json({
        success: true,
        data: {
          streams: publicStreams,
          pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            pages: Math.ceil(total / limitNum)
          }
        }
      });
    } catch (error) {
      console.error('List streams error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async updateStream(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { streamId } = req.params;
      const { title, description, category, tags, isPrivate, isAgeRestricted } = req.body;

      const stream = await this.streamRepository.findOne({
        where: { id: streamId, streamerId: req.user.id }
      });

      if (!stream) {
        res.status(404).json({
          success: false,
          message: 'Stream not found or access denied'
        });
        return;
      }

      if (stream.status === StreamStatus.LIVE) {
        res.status(400).json({
          success: false,
          message: 'Cannot update live stream'
        });
        return;
      }

      // Update fields
      if (title !== undefined) stream.title = title;
      if (description !== undefined) stream.description = description;
      if (category !== undefined) stream.category = category;
      if (tags !== undefined) stream.tags = tags;
      if (isPrivate !== undefined) stream.isPrivate = isPrivate;
      if (isAgeRestricted !== undefined) stream.isAgeRestricted = isAgeRestricted;

      await this.streamRepository.save(stream);

      res.json({
        success: true,
        message: 'Stream updated successfully',
        data: {
          stream: {
            id: stream.id,
            title: stream.title,
            description: stream.description,
            category: stream.category,
            tags: stream.tags,
            isPrivate: stream.isPrivate,
            isAgeRestricted: stream.isAgeRestricted
          }
        }
      });
    } catch (error) {
      console.error('Update stream error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async deleteStream(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { streamId } = req.params;

      const stream = await this.streamRepository.findOne({
        where: { id: streamId, streamerId: req.user.id }
      });

      if (!stream) {
        res.status(404).json({
          success: false,
          message: 'Stream not found or access denied'
        });
        return;
      }

      if (stream.status === StreamStatus.LIVE) {
        res.status(400).json({
          success: false,
          message: 'Cannot delete live stream'
        });
        return;
      }

      await this.streamRepository.remove(stream);

      res.json({
        success: true,
        message: 'Stream deleted successfully'
      });
    } catch (error) {
      console.error('Delete stream error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async updateViewerCount(req: Request, res: Response): Promise<void> {
    try {
      const { streamId } = req.params;
      const { count } = req.body;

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

      stream.updateViewerCount(count);
      await this.streamRepository.save(stream);

      res.json({
        success: true,
        message: 'Viewer count updated',
        data: {
          viewerCount: stream.viewerCount,
          peakViewerCount: stream.peakViewerCount
        }
      });
    } catch (error) {
      console.error('Update viewer count error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }
}
