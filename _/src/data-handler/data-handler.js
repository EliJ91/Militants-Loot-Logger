const fs = require('fs')

const RequestData = require('./request-data')
const ResponseData = require('./response-data')
const EventData = require('./event-data')
const Logger = require('../utils/logger')
const ParserError = require('./parser-error')
const Config = require('../config')

class DataHandler {
  static handleEventData(event) {
    const eventId = event?.parameters?.[252]

    try {
      if (!event || event.eventCode !== 1) {
        return
      }

      logDecoded('event-data', eventId, event)

      switch (eventId) {
        // case Config.events.EvInventoryPutItem:
        //   return EventData.EvInventoryPutItem.handle(event)

        case Config.events.EvNewCharacter:
          return EventData.EvNewCharacter.handle(event)

        case Config.events.EvNewEquipmentItem:
          return EventData.EvNewEquipmentItem.handle(event)

        case Config.events.EvNewSiegeBannerItem:
          return EventData.EvNewSiegeBannerItem.handle(event)

        case Config.events.EvNewSimpleItem:
          return EventData.EvNewSimpleItem.handle(event)

        case Config.events.EvNewLoot:
          return EventData.EvNewLoot.handle(event)

        case Config.events.EvAttachItemContainer:
          return EventData.EvAttachItemContainer.handle(event)

        case Config.events.EvDetachItemContainer:
          return EventData.EvDetachItemContainer.handle(event)

        case Config.events.EvCharacterStats:
          return EventData.EvCharacterStats.handle(event)

        case Config.events.EvOtherGrabbedLoot:
          return EventData.EvOtherGrabbedLoot.handle(event)

        case Config.events.EvNewLootChest:
          return EventData.EvNewLootChest.handle(event)

        // case Config.events.EvUpdateLootChest:
        //   return EventData.EvUpdateLootChest.handle(event)

        default:
          logUnhandled('event-data', eventId, event)

          if (process.env.LOG_UNPROCESSED)
            Logger.silly('handleEventData', event.parameters)
      }
    } catch (error) {
      logHandlerError('event-data', eventId, error)
    }
  }

  static handleRequestData(event) {
    const eventId = event?.parameters?.[253]

    try {
      logDecoded('request-data', eventId, event)

      switch (eventId) {
        case Config.events.OpInventoryMoveItem:
          return RequestData.OpInventoryMoveItem.handle(event)

        case Config.events.OpInventoryMoveItems:
          return RequestData.OpInventoryMoveItems.handle(event)

        default:
          logUnhandled('request-data', eventId, event)

          if (process.env.LOG_UNPROCESSED) Logger.silly('handleRequestData', event.parameters)
      }
    } catch (error) {
      logHandlerError('request-data', eventId, error)
    }
  }

  static handleResponseData(event) {
    const eventId = event?.parameters?.[253]

    try {
      logDecoded('response-data', eventId, event)

      switch (eventId) {
        case Config.events.OpJoin:
          return ResponseData.OpJoin.handle(event)

        default:
          logUnhandled('response-data', eventId, event)

          if (process.env.LOG_UNPROCESSED) Logger.silly('handleResponseData', event.parameters)
      }
    } catch (error) {
      logHandlerError('response-data', eventId, error)
    }
  }
}

function logDecoded(kind, eventId, event) {
  if (!isDiagnosticsEnabled()) {
    return
  }

  Logger.debug(`${kind} decoded`, {
    eventId,
    eventName: getEventName(kind, eventId),
    parameterKeys: Object.keys(event?.parameters ?? {}),
    parameters: formatParameters(event?.parameters ?? {})
  })

  writeDecodedEvent({
    status: 'decoded',
    kind,
    eventId,
    eventName: getEventName(kind, eventId),
    messageCode: getMessageCode(kind, event),
    parameters: formatParameters(event?.parameters ?? {})
  })
}

function logUnhandled(kind, eventId, event) {
  if (!isDiagnosticsEnabled()) {
    return
  }

  Logger.debug(`${kind} unhandled`, {
    eventId,
    eventName: getEventName(kind, eventId),
    parameterKeys: Object.keys(event?.parameters ?? {}),
    parameters: formatParameters(event?.parameters ?? {})
  })
}

function logHandlerError(kind, eventId, error) {
  const context = {
    eventId,
    eventName: getEventName(kind, eventId)
  }

  if (error instanceof ParserError) {
    Logger.warn(`${kind} parser skipped event: ${error.message}`, context)
    return
  }

  Logger.error(`${kind} handler failed`, error, context)
}

function getEventName(kind, eventId) {
  const prefix = kind === 'event-data' ? 'Ev' : 'Op'

  return (
    Object.entries(Config.events)
      .find(([name, id]) => name.startsWith(prefix) && id === eventId)?.[0] ??
    'unknown'
  )
}

function isDiagnosticsEnabled() {
  return ['1', 'true', 'yes'].includes(
    String(process.env.AO_LOOT_DEBUG).toLowerCase()
  )
}

function getMessageCode(kind, event) {
  if (kind === 'event-data') {
    return event?.eventCode
  }

  return event?.operationCode
}

function formatParameters(parameters) {
  return Object.fromEntries(
    Object.entries(parameters).map(([key, value]) => [key, formatValue(value)])
  )
}

function formatValue(value) {
  if (typeof value === 'bigint') {
    return value.toString()
  }

  if (Buffer.isBuffer(value)) {
    return {
      type: 'bytes',
      hex: value.toString('hex'),
      bytes: Array.from(value)
    }
  }

  if (Array.isArray(value)) {
    return value.map(formatValue)
  }

  if (value != null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, childValue]) => [
        key,
        formatValue(childValue)
      ])
    )
  }

  return value
}

function writeDecodedEvent(entry) {
  if (!isDiagnosticsEnabled()) {
    return
  }

  const line = JSON.stringify({
    timestampUtc: new Date().toISOString(),
    ...entry
  })

  fs.appendFileSync('decoded-events.jsonl', line + '\n')
}

module.exports = DataHandler
