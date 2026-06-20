const fs = require('fs')
const path = require('path')

const { red, green } = require('./utils/colors')
const formatPlayerName = require('./utils/format-player-name')
const shouldIgnoreItem = require('./ignored-items')
const PlayerMetadataResolver = require('./player-metadata-resolver')

const FIELD_DELIMITER = ';'
const LINE_ENDING = '\n'
const LOG_HEADER = [
  'timestamp_utc',
  'looted_by__alliance',
  'looted_by__guild',
  'looted_by__name',
  'item_id',
  'item_name',
  'quantity',
  'looted_from__alliance',
  'looted_from__guild',
  'looted_from__name'
]

class LootLogger {
  constructor() {
    this.stream = null
    this.logFileName = null
    this.nextLogFileName = null
    this.isActive = false
    this.pendingWrites = new Set()
    this.writeDelayMs = parseInt(process.env.AO_LOOT_WRITE_DELAY_MS ?? '2500', 10)

    process.on('exit', () => {
      this.close()
    })
  }

  start() {
    this.close()

    if (this.nextLogFileName) {
      this.logFileName = this.nextLogFileName
      this.nextLogFileName = null
    } else {
      this.createNewLogFileName()
    }

    return this.init()
  }

  init() {
    if (this.stream != null) {
      this.stream.close()
    }

    this.stream = fs.createWriteStream(this.logFileName, { flags: 'a' })
    this.isActive = true
    this.stream.write(LOG_HEADER.join(FIELD_DELIMITER) + LINE_ENDING)

    return this.logFileName
  }

  createNewLogFileName() {
    const d = new Date()
    const datetime = [
      d.getFullYear(),
      d.getMonth() + 1,
      d.getDate(),
      d.getHours(),
      d.getMinutes(),
      d.getSeconds()
    ]
      .map((n) => n.toString().padStart(2, '0'))
      .join('-')

    this.logFileName = findAvailableFileName(`loot-events-${datetime}.txt`)
  }

  async setFileName(title) {
    if (this.isActive) {
      throw new Error('Stop the active loot log before choosing another file name')
    }

    const newFileName = normalizeLogFileName(title)
    assertFileNameAvailable(newFileName)
    this.nextLogFileName = newFileName
    return newFileName
  }

  useAutomaticFileName() {
    if (!this.isActive) {
      this.nextLogFileName = null
    }
  }

  write(event) {
    if (!this.isActive || shouldIgnoreItem(event)) {
      return
    }


    if (this.writeDelayMs <= 0) {
      return this.writeNow(event)
    }

    const pending = { event, timer: null }

    pending.timer = setTimeout(() => {
      this.pendingWrites.delete(pending)
      this.writeNow(event)
    }, this.writeDelayMs)

    this.pendingWrites.add(pending)
  }

  writeNow(event) {
    if (!this.isActive || shouldIgnoreItem(event)) {
      return
    }


    if (this.stream == null) {
      return
    }

    const { date, itemId, quantity, itemName, lootedBy, lootedFrom } = event
    const line = formatLootTextRow({
      date,
      itemId,
      quantity,
      itemName,
      lootedBy,
      lootedFrom
    })

    this.stream.write(line + LINE_ENDING)
    console.info(
      this.formatLootLog({ date, lootedBy, lootedFrom, quantity, itemName })
    )
  }

  formatLootLog({ date, lootedBy, itemName, lootedFrom, quantity }) {
    const hours = date.getUTCHours().toString().padStart(2, '0')
    const minute = date.getUTCMinutes().toString().padStart(2, '0')
    const seconds = date.getUTCSeconds().toString().padStart(2, '0')

    return `${hours}:${minute}:${seconds} UTC: ${formatPlayerName(
      lootedBy,
      green
    )} looted ${quantity}x ${itemName} from ${formatPlayerName(
      lootedFrom,
      red
    )}.`
  }

  close() {
    this.flushPendingWrites()

    if (this.stream != null) {
      this.stream.close()
    }

    this.stream = null
    this.isActive = false
  }

  async closeAsync() {
    await PlayerMetadataResolver.waitForPending()
    this.flushPendingWrites()

    if (this.stream == null) {
      this.isActive = false
      return
    }

    const stream = this.stream
    this.stream = null
    this.isActive = false
    await endStream(stream)
  }

  flushPendingWrites() {
    for (const pending of this.pendingWrites) {
      clearTimeout(pending.timer)
      this.writeNow(pending.event)
    }

    this.pendingWrites.clear()
  }

}

function normalizeLogFileName(title) {
  let fileName = String(title ?? '').trim()

  if (!fileName) {
    throw new Error('No file name was entered')
  }

  fileName = fileName.replace(/\.txt$/i, '')
  fileName = fileName.replace(/[<>:"/\\|?*\u0000-\u001F]/g, ' ')
  fileName = fileName.replace(/\s+/g, ' ').replace(/[. ]+$/g, '').trim()

  if (!fileName) {
    throw new Error('The file name must contain letters or numbers')
  }

  fileName = fileName.slice(0, 120).replace(/[. ]+$/g, '')

  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(fileName)) {
    throw new Error('That file name is reserved by Windows')
  }

  return `${fileName}.txt`
}

function findAvailableFileName(preferredFileName) {
  if (!fs.existsSync(preferredFileName)) {
    return preferredFileName
  }

  const extension = path.extname(preferredFileName)
  const baseName = preferredFileName.slice(0, -extension.length)
  let number = 2

  while (fs.existsSync(`${baseName}-${number}${extension}`)) {
    number += 1
  }

  return `${baseName}-${number}${extension}`
}

function assertFileNameAvailable(fileName) {
  if (fs.existsSync(fileName)) {
    throw new Error(`A file named "${fileName}" already exists`)
  }
}

function endStream(stream) {
  if (stream == null) {
    return Promise.resolve()
  }

  return new Promise((resolve, reject) => {
    stream.once('error', reject)
    stream.end(resolve)
  })
}

function formatLootTextRow({ date, itemId, quantity, itemName, lootedBy, lootedFrom }) {
  return [
    date.toISOString(),
    lootedBy.allianceName ?? '',
    lootedBy.guildName ?? '',
    lootedBy.playerName,
    itemId,
    itemName,
    quantity,
    lootedFrom.allianceName ?? '',
    lootedFrom.guildName ?? '',
    lootedFrom.playerName
  ]
    .map(formatField)
    .join(FIELD_DELIMITER)
}

function formatField(value) {
  return String(value ?? '').replace(/[\r\n;]/g, ' ')
}

module.exports = new LootLogger()


