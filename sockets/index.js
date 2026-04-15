// /sockets/index.js
const { Server } = require('socket.io')
const jwt = require('jsonwebtoken')

const registerUserSocket = require('./user.socket')
const registerMerchantSocket = require('./merchant.socket')
const registerAdminSocket = require('./admin.socket')

// Singleton reference
let ioInstance = null

/**
 * Initialize Socket.IO
 * This should be called ONCE from server.js
 */
const initSocket = (httpServer) => {
  if (ioInstance) {
    console.warn('⚠️ Socket.IO already initialized')
    return ioInstance
  }

  const io = new Server(httpServer, {
    cors: {
      origin: '*', // tighten later if needed
      methods: ['GET', 'POST']
    }
  })

  /**
   * 🔐 SOCKET AUTH MIDDLEWARE (JWT)
   */
  io.use((socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.split(' ')[1]

      if (!token) {
        return next(new Error('SOCKET_AUTH_REQUIRED'))
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET)

      // Attach user info to socket
      socket.user = decoded
      socket.userId = decoded._id
      socket.role = decoded.userType || decoded.role

      return next()
    } catch (err) {
      return next(new Error('SOCKET_UNAUTHORIZED'))
    }
  })

  /**
   * 🔌 CONNECTION HANDLER
   */
  io.on('connection', (socket) => {
    const role = socket.role
    const userId = socket.userId

    console.log(
      `🔌 Socket connected | role=${role} | userId=${userId} | socketId=${socket.id}`
    )

    // Join role-based room
    if (role && userId) {
      socket.join(`${role}:${userId}`)
    }

    if (role === 'admin' || role === 'subAdmin') {
      socket.join('ADMIN_SYSTEM')
    }

    // Register role-specific listeners
    switch (role) {
      case 'user':
        registerUserSocket(io, socket)
        break

      case 'merchant':
        registerMerchantSocket(io, socket)
        break

      case 'admin':
      case 'subAdmin':
        registerAdminSocket(io, socket)
        break

      default:
        console.warn('⚠️ Unknown socket role:', role)
    }

    socket.on('disconnect', (reason) => {
      console.log(
        `❌ Socket disconnected | role=${role} | userId=${userId} | reason=${reason}`
      )
    })
  })

  ioInstance = io
  console.log('✅ Socket.IO initialized successfully')

  return io
}

/**
 * Safe getter (used by socket.emitter.js)
 */
const getIO = () => {
  if (!ioInstance) {
    throw new Error('Socket.IO not initialized')
  }
  return ioInstance
}

module.exports = {
  initSocket,
  getIO
}
