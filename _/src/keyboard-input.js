const { EventEmitter } = require('events')

class KeyboardInput extends EventEmitter {
  constructor() {
    super()

    this.minTimeBetweenPress = 2000
    this.block = false
    this.isInitialized = false
    this.isSuspended = false

    this.onKeyPressed = (key) => {
      if (this.block) {
        return
      }

      this.block = true

      setTimeout(() => (this.block = false), this.minTimeBetweenPress)

      this.emit('key-pressed', key)
    }
  }

  init() {
    // when running with nodemon, process.stdin.setRawMode will be null
    if (process.stdin.setRawMode == null) {
      return
    }

    if (this.isInitialized) {
      return
    }

    process.stdin.setRawMode(true)

    process.stdin.resume()

    process.stdin.setEncoding('utf8')

    process.stdin.on('data', this.onKeyPressed)
    this.isInitialized = true

    process.on('exit', () => {
      process.stdin.removeListener('data', this.onKeyPressed)
    })
  }

  suspend() {
    if (!this.isInitialized || this.isSuspended) {
      return
    }

    process.stdin.removeListener('data', this.onKeyPressed)

    if (process.stdin.setRawMode != null) {
      process.stdin.setRawMode(false)
    }

    this.isSuspended = true
    this.block = false
  }

  resume() {
    if (!this.isInitialized || !this.isSuspended) {
      return
    }

    if (process.stdin.setRawMode != null) {
      process.stdin.setRawMode(true)
    }

    process.stdin.resume()
    process.stdin.on('data', this.onKeyPressed)
    this.isSuspended = false
  }
}

module.exports = new KeyboardInput()
