import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';

export const validateRequest = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { error, value } = schema.validate(req.body);
    
    if (error) {
      const errorMessage = error.details.map(detail => detail.message).join(', ');
      res.status(400).json({
        success: false,
        message: 'Validation error',
        errors: error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message
        }))
      });
      return;
    }

    req.body = value;
    next();
  };
};

export const validateQuery = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { error, value } = schema.validate(req.query);
    
    if (error) {
      const errorMessage = error.details.map(detail => detail.message).join(', ');
      res.status(400).json({
        success: false,
        message: 'Query validation error',
        errors: error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message
        }))
      });
      return;
    }

    req.query = value;
    next();
  };
};

export const validateParams = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { error, value } = schema.validate(req.params);
    
    if (error) {
      const errorMessage = error.details.map(detail => detail.message).join(', ');
      res.status(400).json({
        success: false,
        message: 'Parameter validation error',
        errors: error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message
        }))
      });
      return;
    }

    req.params = value;
    next();
  };
};

// Common validation schemas
export const authSchemas = {
  register: Joi.object({
    email: Joi.string().email().required(),
    username: Joi.string().alphanum().min(3).max(30).required(),
    password: Joi.string().min(8).required(),
    role: Joi.string().valid('user', 'streamer').default('user'),
    displayName: Joi.string().max(100).optional(),
    bio: Joi.string().max(500).optional()
  }),

  login: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().required()
  }),

  changePassword: Joi.object({
    currentPassword: Joi.string().required(),
    newPassword: Joi.string().min(8).required()
  })
};

export const streamSchemas = {
  createStream: Joi.object({
    title: Joi.string().min(1).max(200).required(),
    description: Joi.string().max(1000).optional(),
    category: Joi.string().max(100).optional(),
    tags: Joi.string().max(500).optional(),
    isPrivate: Joi.boolean().default(false),
    isAgeRestricted: Joi.boolean().default(false),
    scheduledStartTime: Joi.date().optional()
  }),

  updateStream: Joi.object({
    title: Joi.string().min(1).max(200).optional(),
    description: Joi.string().max(1000).optional(),
    category: Joi.string().max(100).optional(),
    tags: Joi.string().max(500).optional(),
    isPrivate: Joi.boolean().optional(),
    isAgeRestricted: Joi.boolean().optional()
  })
};

export const commentSchemas = {
  createComment: Joi.object({
    message: Joi.string().min(1).max(1000).required(),
    parentCommentId: Joi.string().uuid().optional()
  }),

  updateComment: Joi.object({
    message: Joi.string().min(1).max(1000).required()
  })
};

export const messageSchemas = {
  sendMessage: Joi.object({
    content: Joi.string().min(1).max(2000).required(),
    receiverId: Joi.string().uuid().required(),
    type: Joi.string().valid('text', 'image', 'file').default('text'),
    fileUrl: Joi.string().uri().optional(),
    fileName: Joi.string().max(100).optional(),
    fileType: Joi.string().max(50).optional(),
    fileSize: Joi.number().positive().optional(),
    replyToMessageId: Joi.string().uuid().optional()
  })
};

export const agoraSchemas = {
  generateToken: Joi.object({
    channelName: Joi.string().min(1).max(100).required(),
    uid: Joi.string().required(),
    role: Joi.string().valid('publisher', 'subscriber').required(),
    privilegeExpiredTs: Joi.number().positive().optional()
  })
};
