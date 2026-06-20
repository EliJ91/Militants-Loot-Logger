const fs = require('fs')
const path = require('path')

const SETTINGS_FILE_NAME = 'ao-loot-logger-settings.json'

class Settings {
  constructor() {
    this.filePath = path.join(process.cwd(), SETTINGS_FILE_NAME)
    this.data = this.load()
  }

  load() {
    try {
      return JSON.parse(fs.readFileSync(this.filePath, 'utf8'))
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.warn(`Could not read ${SETTINGS_FILE_NAME}. Starting with empty settings.`)
      }

      return {}
    }
  }

  save() {
    fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2) + '\n')
  }

  getUsername() {
    return String(this.data.username ?? '').trim()
  }

  setUsername(username) {
    this.data.username = String(username ?? '').trim()
    this.save()

    return this.data.username
  }
}

module.exports = new Settings()
