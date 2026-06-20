const MemoryStorage = require('../../storage/memory-storage')
const LootLogger = require('../../loot-logger')
const uuidStringify = require('../../utils/uuid-stringify')
const Logger = require('../../utils/logger')
const ParserError = require('../parser-error')

const name = 'OpInventoryMoveItems'

function handle(event) {
  const { fromUuid, toUuid, objectIds, quantities } = parse(event)

  Logger.debug('OpInventoryMoveItems', {
    fromUuid,
    toUuid,
    objectIds,
    quantities
  })

  if (fromUuid === toUuid) {
    return
  }

  const container = MemoryStorage.containers.getByUUID(fromUuid)

  if (container == null || container.type === 'chest') {
    return
  }

  for (let i = 0; i < objectIds.length; i++) {
    const objectId = objectIds[i]
    const loot = findLoot(container, objectId)

    if (loot == null) {
      continue
    }

    const owner = loot.owner ?? container.owner

    if (owner == null) {
      continue
    }

    const lootedBy =
      MemoryStorage.players.self ??
      MemoryStorage.players.getByName('You') ??
      MemoryStorage.players.add({ playerName: 'You' })
    const lootedFrom =
      MemoryStorage.players.getByName(owner) ??
      MemoryStorage.players.add({ playerName: owner })
    const date = new Date()

    LootLogger.write({
      date,
      itemId: loot.itemId,
      quantity: quantities[i] ?? loot.quantity,
      itemName: loot.itemName,
      lootedBy,
      lootedFrom
    })

    MemoryStorage.loots.deleteById(objectId)
    removeLootFromContainer(container, objectId)
  }
}

function parse(event) {
  const fromEncodedUuid = event.parameters[0]

  if (!isByteArray(fromEncodedUuid, 16)) {
    throw new ParserError(
      'OpInventoryMoveItems has invalid fromEncodedUuid parameter'
    )
  }

  const toEncodedUuid = event.parameters[2]

  if (!isByteArray(toEncodedUuid, 16)) {
    throw new ParserError(
      'OpInventoryMoveItems has invalid toEncodedUuid parameter'
    )
  }

  const objectIds = event.parameters[4]

  if (!Array.isArray(objectIds)) {
    throw new ParserError('OpInventoryMoveItems has invalid objectIds parameter')
  }

  const quantities = event.parameters[5] ?? []

  if (!Array.isArray(quantities)) {
    throw new ParserError('OpInventoryMoveItems has invalid quantities parameter')
  }

  return {
    fromUuid: uuidStringify(fromEncodedUuid),
    toUuid: uuidStringify(toEncodedUuid),
    objectIds: objectIds.filter((objectId) => typeof objectId === 'number'),
    quantities: quantities.filter((quantity) => typeof quantity === 'number')
  }
}

function findLoot(container, objectId) {
  return (
    MemoryStorage.loots.getById(objectId) ??
    Object.values(container.items).find((loot) => loot.objectId === objectId)
  )
}

function removeLootFromContainer(container, objectId) {
  for (const [slot, loot] of Object.entries(container.items)) {
    if (loot?.objectId === objectId) {
      delete container.items[slot]
    }
  }
}

function isByteArray(value, length) {
  return (
    (Array.isArray(value) || Buffer.isBuffer(value) || value instanceof Uint8Array) &&
    value.length === length
  )
}

module.exports = { name, handle, parse }
