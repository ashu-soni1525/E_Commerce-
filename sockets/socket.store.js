// /sockets/socket.store.js

/**
 * Socket connection store
 *
 * Responsibility:
 * - Track active socket connections per user
 * - Support multi-tab / multi-device connections
 * - Provide safe lookup for emitters
 *
 * NOTE:
 * - This is intentionally in-memory
 * - Can be replaced with Redis later without API change
 */

class SocketStore {
  constructor() {
    /**
     * Map<key, Set<socketId>>
     * key = `${role}:${userId}`
     */
    this.store = new Map()
  }

  /**
   * Build store key
   */
  _key(role, userId) {
    if (!role || !userId) return null
    return `${role}:${String(userId)}`
  }

  /**
   * Add a socket connection
   */
  add({ role, userId, socketId }) {
    const key = this._key(role, userId)
    if (!key || !socketId) return

    if (!this.store.has(key)) {
      this.store.set(key, new Set())
    }

    this.store.get(key).add(socketId)
  }

  remove({ role, userId, socketId }) {
    if (!socketId) return

    if (!role || !userId) {
      // fallback safety cleanup
      this.removeSocketId(socketId)
      return
    }

    const key = this._key(role, userId)
    if (!key) return

    const socketSet = this.store.get(key)
    if (!socketSet) return

    socketSet.delete(socketId)

    if (socketSet.size === 0) {
      this.store.delete(key)
    }
  }

  /**
   * Get all socket IDs for a user
   */
  getSockets({ role, userId }) {
    const key = this._key(role, userId)
    if (!key) return []

    const socketSet = this.store.get(key)
    if (!socketSet) return []

    return Array.from(socketSet)
  }

  /**
   * Check if user is online
   */
  isOnline({ role, userId }) {
    const sockets = this.getSockets({ role, userId })
    return sockets.length > 0
  }

  /**
   * Remove socketId from ALL users
   * (used on disconnect safety)
   */
  removeSocketId(socketId) {
    if (!socketId) return

    for (const [key, socketSet] of this.store.entries()) {
      if (socketSet.has(socketId)) {
        socketSet.delete(socketId)

        if (socketSet.size === 0) {
          this.store.delete(key)
        }
      }
    }
  }

  /**
   * Debug snapshot (DO NOT expose in prod APIs)
   */
  snapshot() {
    const result = {}
    for (const [key, set] of this.store.entries()) {
      result[key] = Array.from(set)
    }
    return result
  }
}

// Singleton instance (important)
const socketStore = new SocketStore()

module.exports = socketStore
