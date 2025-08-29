# Pikmi Backend - Live Streaming Platform

A robust, enterprise-grade backend for the Pikmi live streaming application built with Node.js, Express, TypeScript, TypeORM, and Socket.IO.

## 🚀 Features

- **User Authentication & Authorization**: JWT-based auth with role-based access control
- **Live Streaming**: Agora integration for high-quality video streaming
- **Real-time Comments**: Live chat during streams with threading support
- **Direct Messaging**: User-to-user and streamer-to-user chat system
- **Stream Management**: Create, start, stop, and manage live streams
- **Scalable Architecture**: Built for 100k+ concurrent users
- **Security**: Rate limiting, CORS, helmet, input validation

## 🏗️ Architecture

```
/backend
├── src/
│   ├── config/          # Database, Agora, and environment config
│   ├── controllers/     # Business logic handlers
│   ├── middlewares/     # Auth, validation, and security
│   ├── models/          # TypeORM entities
│   ├── routes/          # Express route definitions
│   ├── socket.ts        # Socket.IO real-time communication
│   └── app.ts           # Main Express application
├── server.js            # Server entry point
├── package.json         # Dependencies and scripts
└── tsconfig.json        # TypeScript configuration
```

## 🛠️ Tech Stack

- **Runtime**: Node.js
- **Framework**: Express.js
- **Language**: TypeScript
- **Database**: MySQL with TypeORM
- **Real-time**: Socket.IO
- **Streaming**: Agora RTC
- **Security**: JWT, bcrypt, helmet
- **Validation**: Joi

## 📋 Prerequisites

- Node.js 18+ 
- MySQL 8.0+
- Git Bash (required for Pikmi development)

## 🚀 Quick Start

### 1. Install Dependencies

```bash
cd backend
npm install
```

### 2. Environment Setup

Copy the environment template and configure your settings:

```bash
cp env.example .env
```

Edit `.env` with your configuration:

```env
# Database
DB_HOST=localhost
DB_PORT=3306
DB_NAME=pikmi
DB_USERNAME=root
DB_PASSWORD=root1234

# JWT
JWT_SECRET=your-super-secret-jwt-key
JWT_EXPIRES_IN=7d

# Agora (get from agora.io)
AGORA_APP_ID=your-agora-app-id
AGORA_APP_CERTIFICATE=your-agora-app-certificate

# Server
PORT=3000
NODE_ENV=development
```

### 3. Database Setup

Create the MySQL database:

```sql
CREATE DATABASE pikmi CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 4. Build and Run

```bash
# Build TypeScript
npm run build

# Start development server
npm run dev

# Or start production server
npm start
```

The server will start on `http://localhost:3000`

## 📚 API Documentation

### Authentication

#### Register User
```http
POST /api/auth/register
Content-Type: application/json

{
  "email": "user@example.com",
  "username": "username",
  "password": "password123",
  "role": "user",
  "displayName": "Display Name",
  "bio": "User bio"
}
```

#### Login
```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "password123"
}
```

### Streaming

#### Create Stream
```http
POST /api/streams
Authorization: Bearer <token>
Content-Type: application/json

{
  "title": "My Live Stream",
  "description": "Stream description",
  "category": "Gaming",
  "isPrivate": false
}
```

#### Start Stream
```http
PUT /api/streams/{streamId}/start
Authorization: Bearer <token>
```

#### End Stream
```http
PUT /api/streams/{streamId}/end
Authorization: Bearer <token>
```

### Agora Integration

#### Generate Streaming Token
```http
POST /api/agora/token
Authorization: Bearer <token>
Content-Type: application/json

{
  "channelName": "stream-channel-name",
  "uid": "user-id",
  "role": "publisher"
}
```

### Live Comments

#### Post Comment
```http
POST /api/comments
Authorization: Bearer <token>
Content-Type: application/json

{
  "streamId": "stream-id",
  "message": "Great stream!",
  "parentCommentId": "optional-reply-to"
}
```

#### Get Stream Comments
```http
GET /api/comments/stream/{streamId}?page=1&limit=50
```

### Direct Messaging

#### Send Message
```http
POST /api/chat/send
Authorization: Bearer <token>
Content-Type: application/json

{
  "receiverId": "user-id",
  "content": "Hello!",
  "type": "text"
}
```

#### Get Conversations
```http
GET /api/chat/conversations?page=1&limit=20
Authorization: Bearer <token>
```

## 🔌 Socket.IO Events

### Stream Events

```javascript
// Join stream
socket.emit('stream:join', { streamId: 'stream-id' });

// Leave stream
socket.emit('stream:leave', { streamId: 'stream-id' });

// Listen for stream updates
socket.on('stream:userJoined', (data) => {});
socket.on('stream:userLeft', (data) => {});
```

### Comment Events

```javascript
// Post comment
socket.emit('comment:new', {
  streamId: 'stream-id',
  message: 'Comment text',
  parentCommentId: 'optional-reply-to'
});

// Listen for new comments
socket.on('comment:new', (data) => {});
```

### Chat Events

```javascript
// Join chat
socket.emit('chat:join', { conversationId: 'conversation-id' });

// Send message
socket.emit('chat:newMessage', {
  receiverId: 'user-id',
  content: 'Message text',
  type: 'text'
});

// Listen for messages
socket.on('chat:newMessage', (data) => {});
socket.on('chat:userTyping', (data) => {});
```

## 🔐 User Roles

- **user**: Basic user, can watch streams and comment
- **streamer**: Can create and manage live streams
- **moderator**: Can moderate content and users
- **admin**: Full system access

## 🚀 Development

### Scripts

```bash
# Development with auto-reload
npm run dev

# Build TypeScript
npm run build

# Start production server
npm start

# Run tests
npm test
```

### Code Structure

- **Controllers**: Handle HTTP requests and business logic
- **Models**: TypeORM entities with database relationships
- **Middlewares**: Authentication, validation, and security
- **Routes**: API endpoint definitions
- **Services**: Business logic and external integrations

### Database Migrations

The system uses TypeORM's auto-synchronization in development. For production:

```bash
# Generate migration
npm run typeorm migration:generate -- -n MigrationName

# Run migrations
npm run typeorm migration:run
```

## 🔒 Security Features

- JWT authentication with configurable expiration
- Password hashing with bcrypt
- Rate limiting (100 requests per 15 minutes)
- CORS protection
- Input validation with Joi
- SQL injection protection via TypeORM
- XSS protection via helmet

## 📊 Performance & Scaling

- Connection pooling with TypeORM
- Efficient database queries with proper indexing
- Socket.IO room-based broadcasting
- Rate limiting to prevent abuse
- Optimized for high concurrent users

## 🧪 Testing

```bash
# Run tests
npm test

# Run with coverage
npm run test:coverage

# Run specific test file
npm test -- --grep "AuthController"
```

## 🚀 Deployment

### Production Build

```bash
npm run build
NODE_ENV=production npm start
```

### Environment Variables

Ensure all production environment variables are set:

```env
NODE_ENV=production
JWT_SECRET=very-long-secure-secret
DB_HOST=production-db-host
AGORA_APP_ID=your-agora-app-id
AGORA_APP_CERTIFICATE=your-agora-app-certificate
```

### Docker (Optional)

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY dist ./dist
EXPOSE 3000
CMD ["npm", "start"]
```

## 🤝 Contributing

1. Follow the existing code style
2. Add tests for new features
3. Update documentation
4. Use Git Bash for all terminal operations
5. Follow FSD (Feature-Sliced Design) architecture

## 📝 License

MIT License - see LICENSE file for details

## 🆘 Support

For issues and questions:
- Check the API documentation
- Review the code examples
- Check the logs for error details
- Ensure all environment variables are set correctly

## 🔄 Updates

This backend is designed to be easily extensible. Future features can include:
- Redis for session management
- File upload handling
- Advanced analytics
- Push notifications
- Multi-language support
