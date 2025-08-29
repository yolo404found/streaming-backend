import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth';
import { AgoraService, AgoraTokenPayload } from '../config/agora';
import { AppDataSource } from '../config/database';
import { Stream, StreamStatus } from '../models/Stream';

export class AgoraController {
  private static streamRepository = AppDataSource.getRepository(Stream);

  static async generateToken(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
        return;
      }

      const { channelName, uid, role, privilegeExpiredTs } = req.body;

      // Validate channel name format
      if (!channelName || typeof channelName !== 'string') {
        res.status(400).json({
          success: false,
          message: 'Valid channel name is required'
        });
        return;
      }

      // Check if stream exists and is live (for viewers)
      if (role === 'subscriber') {
        const stream = await this.streamRepository.findOne({
          where: { channelName, status: StreamStatus.LIVE }
        });

        if (!stream) {
          res.status(404).json({
            success: false,
            message: 'Stream is not live or does not exist'
          });
          return;
        }
      }

      // Check if user is the streamer (for publishers)
      if (role === 'publisher') {
        const stream = await this.streamRepository.findOne({
          where: { channelName, streamerId: req.user.id }
        });

        if (!stream) {
          res.status(403).json({
            success: false,
            message: 'Access denied: You can only publish to your own streams'
          });
          return;
        }

        if (stream.status !== StreamStatus.LIVE) {
          res.status(400).json({
            success: false,
            message: 'Stream must be live to publish'
          });
          return;
        }
      }

      // Generate token payload
      const tokenPayload: AgoraTokenPayload = {
        channelName,
        uid: uid || req.user.id,
        role,
        privilegeExpiredTs: privilegeExpiredTs || 3600 // 1 hour default
      };

      // Generate Agora token
      const token = AgoraService.generateToken(tokenPayload);

      // Calculate expiration time
      const expirationTime = new Date();
      expirationTime.setSeconds(expirationTime.getSeconds() + (privilegeExpiredTs || 3600));

      res.json({
        success: true,
        message: 'Token generated successfully',
        data: {
          token,
          channelName,
          uid: tokenPayload.uid,
          role,
          expiresAt: expirationTime,
          privilegeExpiredTs: tokenPayload.privilegeExpiredTs
        }
      });
    } catch (error) {
      console.error('Generate token error:', error);
      
      if (error instanceof Error && error.message.includes('Agora configuration')) {
        res.status(500).json({
          success: false,
          message: 'Streaming service temporarily unavailable'
        });
      } else {
        res.status(500).json({
          success: false,
          message: 'Internal server error'
        });
      }
    }
  }

  static async validateToken(req: Request, res: Response): Promise<void> {
    try {
      const { token } = req.body;

      if (!token) {
        res.status(400).json({
          success: false,
          message: 'Token is required'
        });
        return;
      }

      const isValid = AgoraService.validateToken(token);

      res.json({
        success: true,
        data: {
          isValid
        }
      });
    } catch (error) {
      console.error('Validate token error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async getStreamInfo(req: Request, res: Response): Promise<void> {
    try {
      const { channelName } = req.params;

      if (!channelName) {
        res.status(400).json({
          success: false,
          message: 'Channel name is required'
        });
        return;
      }

      const stream = await this.streamRepository.findOne({
        where: { channelName },
        relations: ['streamer']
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
      console.error('Get stream info error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async getActiveStreams(req: Request, res: Response): Promise<void> {
    try {
      const { limit = 50 } = req.query;
      const limitNum = Math.min(parseInt(limit as string) || 50, 100);

      const streams = await this.streamRepository.find({
        where: { status: StreamStatus.LIVE },
        relations: ['streamer'],
        order: { actualStartTime: 'DESC' },
        take: limitNum
      });

      // Remove sensitive information
      const publicStreams = streams.map(stream => {
        const { streamKey, ...publicStream } = stream;
        return publicStream;
      });

      res.json({
        success: true,
        data: {
          streams: publicStreams,
          count: publicStreams.length
        }
      });
    } catch (error) {
      console.error('Get active streams error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }

  static async getStreamStats(req: AuthenticatedRequest, res: Response): Promise<void> {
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

      // Calculate additional stats
      const stats = {
        id: stream.id,
        channelName: stream.channelName,
        title: stream.title,
        status: stream.status,
        viewerCount: stream.viewerCount,
        peakViewerCount: stream.peakViewerCount,
        likeCount: stream.likeCount,
        commentCount: stream.commentCount,
        startTime: stream.actualStartTime,
        duration: stream.getDurationInMinutes(),
        isLive: stream.isLive()
      };

      res.json({
        success: true,
        data: {
          stats
        }
      });
    } catch (error) {
      console.error('Get stream stats error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  }
}
