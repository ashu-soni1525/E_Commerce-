const util = require('util')

function formatArgs(type, args) {
  const timestamp = new Date().toISOString()

  const msg = [...args]
    .map((arg) => {
      // Serialize objects safely
      if (typeof arg === 'object') {
        try {
          return util.inspect(arg, { depth: 5 })
        } catch {
          return '[Unserializable Object]'
        }
      }
      return arg
    })
    .join(' ')

  return `[${timestamp}] [${type.toUpperCase()}] ${msg}`
}

module.exports = {
  info: (...args) => {
    console.log(formatArgs('info', args))
  },

  warn: (...args) => {
    console.warn(formatArgs('warn', args))
  },

  error: (...args) => {
    console.error(formatArgs('error', args))
  },

  debug: (...args) => {
    if (process.env.NODE_ENV !== 'production') {
      console.debug(formatArgs('debug', args))
    }
  }
}
