const { version } = require('../package.json')

// Photon/Albion event and operation codes (fixed for the game protocol version in use)
const EVENTS = {
  EvInventoryPutItem: 26,
  EvNewCharacter: 29,
  EvNewEquipmentItem: 30,
  EvNewSiegeBannerItem: 31,
  EvNewSimpleItem: 32,
  EvNewLoot: 98,
  EvAttachItemContainer: 99,
  EvDetachItemContainer: 100,
  EvCharacterStats: 143,
  EvOtherGrabbedLoot: 277,
  OpJoin: 2,
  OpInventoryMoveItem: 30,
  OpInventoryMoveItems: 39
}

const DEFAULT_LOOT_LOG_UPLOAD_ENDPOINT =
  'https://maeljnrgffgrljqusnre.supabase.co/functions/v1/loot-logs'

function cleanUrl(value) {
  return String(value ?? '').trim()
}

function getLootLogUploadEndpoint() {
  return (
    cleanUrl(process.env.AO_LOOT_API_URL) ||
    DEFAULT_LOOT_LOG_UPLOAD_ENDPOINT
  )
}

class Config {
  constructor() {
    this.events = EVENTS
    this.START_LOGGER_FILE_KEY = 's'
    this.STOP_LOGGER_FILE_KEY = 'd'
    this.SET_USERNAME_KEY = 'u'
    this.RESTART_NETWORK_FILE_KEY = 'r'
    this.LOOT_LOG_UPLOAD_ENDPOINT = getLootLogUploadEndpoint()
    this.LOOT_LOG_UPLOAD_TIMEOUT_MS = 10000
    this.TITLE = `AO Loot Logger - v${version}`
  }
}

module.exports = new Config()
