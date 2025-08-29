const http = require('http');
const { app, startServer } = require('./dist/app');
const { SocketService } = require('./dist/socket');

// Create HTTP server
const server = http.createServer(app);

// Initialize Socket.IO
const socketService = new SocketService(server);

// Start the server
startServer().then(() => {
  console.log('✅ Backend server started successfully');
  console.log('🔌 Socket.IO initialized');
}).catch((error) => {
  console.error('❌ Failed to start server:', error);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  server.close(() => {
    console.log('Process terminated');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  server.close(() => {
    console.log('Process terminated');
    process.exit(0);
  });
});
