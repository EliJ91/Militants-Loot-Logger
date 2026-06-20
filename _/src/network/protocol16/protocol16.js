const BufferReader = require('../../utils/buffer-reader')
const { DATA_TYPE } = require('./data-type')
const { prettyPrintBuffer } = require('../../utils/binary')
const Logger = require('../../utils/logger')

const V18_TYPE_UNKNOWN = 0
const V18_TYPE_BOOLEAN = 2
const V18_TYPE_BYTE = 3
const V18_TYPE_SHORT = 4
const V18_TYPE_FLOAT = 5
const V18_TYPE_DOUBLE = 6
const V18_TYPE_STRING = 7
const V18_TYPE_NULL = 8
const V18_TYPE_COMPRESSED_INT = 9
const V18_TYPE_COMPRESSED_LONG = 10
const V18_TYPE_INT1 = 11
const V18_TYPE_INT1_NEGATIVE = 12
const V18_TYPE_INT2 = 13
const V18_TYPE_INT2_NEGATIVE = 14
const V18_TYPE_LONG1 = 15
const V18_TYPE_LONG1_NEGATIVE = 16
const V18_TYPE_LONG2 = 17
const V18_TYPE_LONG2_NEGATIVE = 18
const V18_TYPE_CUSTOM = 19
const V18_TYPE_DICTIONARY = 20
const V18_TYPE_HASHTABLE = 21
const V18_TYPE_OBJECT_ARRAY = 23
const V18_TYPE_BOOLEAN_FALSE = 27
const V18_TYPE_BOOLEAN_TRUE = 28
const V18_TYPE_SHORT_ZERO = 29
const V18_TYPE_INT_ZERO = 30
const V18_TYPE_LONG_ZERO = 31
const V18_TYPE_FLOAT_ZERO = 32
const V18_TYPE_DOUBLE_ZERO = 33
const V18_TYPE_BYTE_ZERO = 34
const V18_TYPE_ARRAY_FLAG = 0x40
const MAX_COLLECTION_LENGTH = 4096

class Protocol16 {
  static decodeOperationRequest(buffer, debug) {
    const payload = toPayloadBuffer(buffer)

    try {
      const br = new BufferReader(payload, debug)

      const operationCode = br.readUInt8()
      const parameters = Protocol16.decodeParameterTable(br, debug)

      return { operationCode, parameters }
    } catch (error) {
      try {
        return Protocol16.decodeOperationRequestV18(payload)
      } catch (_v18Error) {
        throw error
      }
    }
  }

  static decodeOperationResponse(buffer, debug) {
    const payload = toPayloadBuffer(buffer)

    try {
      const br = new BufferReader(payload, debug)

      const operationCode = br.readUInt8()
      const returnCode = br.readUInt16BE()

      const paramType = br.readUInt8()
      const debugMessage = Protocol16.readParam(paramType, br)

      const parameters = Protocol16.decodeParameterTable(br, debug)

      return { operationCode, returnCode, debugMessage, parameters }
    } catch (error) {
      try {
        return Protocol16.decodeOperationResponseV18(payload)
      } catch (_v18Error) {
        throw error
      }
    }
  }

  static decodeEventData(buffer, debug) {
    const payload = toPayloadBuffer(buffer)

    if (payload.length === 0) {
      throw new Error('Empty event payload')
    }

    const eventCode = payload[0]

    if (eventCode !== 1) {
      return { eventCode, parameters: {} }
    }

    try {
      const br = new BufferReader(payload, debug)

      br.readUInt8()

      const parameters = Protocol16.decodeParameterTable(br, debug)

      return { eventCode, parameters }
    } catch (error) {
      try {
        return Protocol16.decodeEventDataV18(payload)
      } catch (_v18Error) {
        throw error
      }
    }
  }

  static decodeParameterTable(buffer, debug) {
    const br =
      buffer instanceof BufferReader ? buffer : new BufferReader(buffer, debug)

    const parameters = {}

    const parametersCount = br.readInt16BE()
    const maxPossibleParameters = Math.floor((br.length - br.position) / 2)

    if (parametersCount < 0 || parametersCount > maxPossibleParameters) {
      throw new Error(`invalid parameter count: ${parametersCount}`)
    }

    if (debug) debug.push('    ')

    for (let i = 0; i < parametersCount; i++) {
      if (debug) {
        Logger.debug(debug.join(''), `count: ${i}`)
      }

      const paramId = br.readUInt8()
      const paramType = br.readUInt8()

      if (debug) debug.push('    ')

      parameters[paramId] = Protocol16.readParam(paramType, br)

      if (debug) debug.pop()
    }

    return parameters
  }

  static readParam(paramType, br) {
    switch (paramType) {
      case 0:
      case DATA_TYPE.NIL:
        return null

      case DATA_TYPE.INT8:
        return br.readUInt8()

      case DATA_TYPE.FLOAT32:
        return br.readFloatBE()

      case DATA_TYPE.INT32:
        return br.readInt32BE()

      case 7:
      case DATA_TYPE.INT16:
        return br.readUInt16BE()

      case DATA_TYPE.INT64:
        return br.readBigInt64BE()

      case DATA_TYPE.STRING: {
        const length = br.readUInt16BE()

        return br.readBytes(length).toString()
      }

      case DATA_TYPE.BOOLEAN: {
        const value = br.readUInt8()

        if (value === 0) {
          return false
        }

        if (value === 1) {
          return true
        }

        throw new Error(`Invalid format for boolean: ${value}`)
      }

      case DATA_TYPE.INT8_SLICE: {
        const size = br.readUInt32BE()
        const arr = []

        for (let i = 0; i < size; i++) {
          arr.push(br.readUInt8())
        }

        return arr
      }

      case DATA_TYPE.SLICE: {
        const length = br.readUInt16BE()
        const sliceType = br.readUInt8()
        const arr = []

        for (let i = 0; i < length; i++) {
          arr.push(Protocol16.readParam(sliceType, br))
        }

        return arr
      }

      case DATA_TYPE.DICTIONARY: {
        const keyType = br.readUInt8()
        const valueType = br.readUInt8()
        const length = br.readUInt16BE()

        const dict = {}

        for (let i = 0; i < length; i++) {
          const key = Protocol16.readParam(keyType, br)
          const value = Protocol16.readParam(valueType, br)

          dict[key] = value
        }

        return dict
      }

      default:
        if (br.debug) {
          prettyPrintBuffer(br.readBytes())
        }

        throw new Error(
          `unknown paramType code. paramType=0x${paramType
            .toString(16)
            .toUpperCase()
            .padStart(2, 0)} position=${br.position - 1}`
        )
    }
  }

  static decodeEventDataV18(payload) {
    let offset = 0
    const [eventCode, afterEventCode] = readUInt8(payload, offset)

    offset = afterEventCode

    const decoded = decodeParameterTableV18(payload, offset)

    if (decoded.offset !== payload.length) {
      throw new Error('trailing bytes in Protocol18 event payload')
    }

    return { eventCode, parameters: decoded.parameters }
  }

  static decodeOperationRequestV18(payload) {
    let offset = 0
    const [operationCode, afterOperationCode] = readUInt8(payload, offset)

    offset = afterOperationCode

    const decoded = decodeParameterTableV18(payload, offset)

    if (decoded.offset !== payload.length) {
      throw new Error('trailing bytes in Protocol18 operation payload')
    }

    return { operationCode, parameters: decoded.parameters }
  }

  static decodeOperationResponseV18(payload) {
    let offset = 0
    const [operationCode, afterOperationCode] = readUInt8(payload, offset)
    const [returnCode, afterReturnCode] = readInt16LE(payload, afterOperationCode)
    const [debugType, afterDebugType] = readUInt8(payload, afterReturnCode)

    offset = afterDebugType

    let debugMessage = null

    if (debugType !== V18_TYPE_UNKNOWN && debugType !== V18_TYPE_NULL) {
      const decodedDebug = decodeValueV18(payload, offset, debugType)

      debugMessage = decodedDebug.value == null ? null : String(decodedDebug.value)
      offset = decodedDebug.offset
    }

    const decoded = decodeParameterTableV18(payload, offset)

    if (decoded.offset !== payload.length) {
      throw new Error('trailing bytes in Protocol18 operation response payload')
    }

    return {
      operationCode,
      returnCode,
      debugMessage,
      parameters: decoded.parameters
    }
  }
}

function toPayloadBuffer(buffer) {
  if (buffer instanceof BufferReader) {
    return buffer.slice()
  }

  return Buffer.from(buffer)
}

function decodeParameterTableV18(payload, offset) {
  const decodedCount = readCompressedIntV18(payload, offset)
  const count = decodedCount.value

  offset = decodedCount.offset

  if (count < 0 || count > MAX_COLLECTION_LENGTH) {
    throw new Error(`invalid Protocol18 parameter count: ${count}`)
  }

  const parameters = {}

  for (let i = 0; i < count; i++) {
    const [key, afterKey] = readUInt8(payload, offset)
    const [typeCode, afterTypeCode] = readUInt8(payload, afterKey)
    const decodedValue = decodeValueV18(payload, afterTypeCode, typeCode)

    parameters[key] = decodedValue.value
    offset = decodedValue.offset
  }

  return { parameters, offset }
}

function decodeValueV18(payload, offset, typeCode) {
  switch (typeCode) {
    case V18_TYPE_UNKNOWN:
    case V18_TYPE_NULL:
      return { value: null, offset }

    case V18_TYPE_BOOLEAN: {
      const [value, nextOffset] = readUInt8(payload, offset)

      if (value !== 0 && value !== 1) {
        throw new Error(`invalid Protocol18 boolean: ${value}`)
      }

      return { value: value === 1, offset: nextOffset }
    }

    case V18_TYPE_BYTE: {
      const [value, nextOffset] = readUInt8(payload, offset)

      return { value, offset: nextOffset }
    }

    case V18_TYPE_SHORT: {
      const [value, nextOffset] = readInt16LE(payload, offset)

      return { value, offset: nextOffset }
    }

    case V18_TYPE_FLOAT: {
      const [value, nextOffset] = readFloatLE(payload, offset)

      return { value, offset: nextOffset }
    }

    case V18_TYPE_DOUBLE: {
      const [value, nextOffset] = readDoubleLE(payload, offset)

      return { value, offset: nextOffset }
    }

    case V18_TYPE_STRING: {
      const [value, nextOffset] = readStringV18(payload, offset)

      return { value, offset: nextOffset }
    }

    case V18_TYPE_COMPRESSED_INT:
    case V18_TYPE_COMPRESSED_LONG: {
      const decoded = readCompressedIntV18(payload, offset)

      return { value: decoded.value, offset: decoded.offset }
    }

    case V18_TYPE_INT1:
    case V18_TYPE_LONG1: {
      const [value, nextOffset] = readUInt8(payload, offset)

      return { value, offset: nextOffset }
    }

    case V18_TYPE_INT1_NEGATIVE:
    case V18_TYPE_LONG1_NEGATIVE: {
      const [value, nextOffset] = readUInt8(payload, offset)

      return { value: -value, offset: nextOffset }
    }

    case V18_TYPE_INT2:
    case V18_TYPE_LONG2: {
      const [value, nextOffset] = readUInt16LE(payload, offset)

      return { value, offset: nextOffset }
    }

    case V18_TYPE_INT2_NEGATIVE:
    case V18_TYPE_LONG2_NEGATIVE: {
      const [value, nextOffset] = readUInt16LE(payload, offset)

      return { value: -value, offset: nextOffset }
    }

    case V18_TYPE_CUSTOM:
      return readCustomV18(payload, offset)

    case V18_TYPE_DICTIONARY:
      return readDictionaryV18(payload, offset)

    case V18_TYPE_HASHTABLE:
      return readHashtableV18(payload, offset)

    case V18_TYPE_OBJECT_ARRAY:
      return readObjectArrayV18(payload, offset)

    case V18_TYPE_BOOLEAN_FALSE:
      return { value: false, offset }

    case V18_TYPE_BOOLEAN_TRUE:
      return { value: true, offset }

    case V18_TYPE_SHORT_ZERO:
    case V18_TYPE_INT_ZERO:
    case V18_TYPE_LONG_ZERO:
    case V18_TYPE_FLOAT_ZERO:
    case V18_TYPE_DOUBLE_ZERO:
    case V18_TYPE_BYTE_ZERO:
      return { value: 0, offset }

    default:
      if (typeCode & V18_TYPE_ARRAY_FLAG) {
        return readArrayV18(payload, offset, typeCode & ~V18_TYPE_ARRAY_FLAG)
      }

      throw new Error(`unsupported Protocol18 type code: ${typeCode}`)
  }
}

function readArrayV18(payload, offset, elementType) {
  const decodedLength = readCompressedIntV18(payload, offset)
  const length = decodedLength.value

  offset = decodedLength.offset

  if (length < 0 || length > MAX_COLLECTION_LENGTH) {
    throw new Error(`invalid Protocol18 array length: ${length}`)
  }

  const values = []

  for (let i = 0; i < length; i++) {
    const decoded = decodeValueV18(payload, offset, elementType)

    values.push(decoded.value)
    offset = decoded.offset
  }

  return { value: values, offset }
}

function readObjectArrayV18(payload, offset) {
  const decodedLength = readCompressedIntV18(payload, offset)
  const length = decodedLength.value

  offset = decodedLength.offset

  if (length < 0 || length > MAX_COLLECTION_LENGTH) {
    throw new Error(`invalid Protocol18 object array length: ${length}`)
  }

  const values = []

  for (let i = 0; i < length; i++) {
    const [typeCode, afterTypeCode] = readUInt8(payload, offset)
    const decoded = decodeValueV18(payload, afterTypeCode, typeCode)

    values.push(decoded.value)
    offset = decoded.offset
  }

  return { value: values, offset }
}

function readDictionaryV18(payload, offset) {
  const [keyType, afterKeyType] = readUInt8(payload, offset)
  const [valueType, afterValueType] = readUInt8(payload, afterKeyType)
  const decodedLength = readCompressedIntV18(payload, afterValueType)
  const length = decodedLength.value

  offset = decodedLength.offset

  if (length < 0 || length > MAX_COLLECTION_LENGTH) {
    throw new Error(`invalid Protocol18 dictionary length: ${length}`)
  }

  const values = {}

  for (let i = 0; i < length; i++) {
    const decodedKey = decodeValueV18(payload, offset, keyType)
    const decodedValue = decodeValueV18(payload, decodedKey.offset, valueType)

    values[formatDictionaryKey(decodedKey.value)] = decodedValue.value
    offset = decodedValue.offset
  }

  return { value: values, offset }
}

function readHashtableV18(payload, offset) {
  const decodedLength = readCompressedIntV18(payload, offset)
  const length = decodedLength.value

  offset = decodedLength.offset

  if (length < 0 || length > MAX_COLLECTION_LENGTH) {
    throw new Error(`invalid Protocol18 hashtable length: ${length}`)
  }

  const values = {}

  for (let i = 0; i < length; i++) {
    const [keyType, afterKeyType] = readUInt8(payload, offset)
    const decodedKey = decodeValueV18(payload, afterKeyType, keyType)
    const [valueType, afterValueType] = readUInt8(payload, decodedKey.offset)
    const decodedValue = decodeValueV18(payload, afterValueType, valueType)

    values[formatDictionaryKey(decodedKey.value)] = decodedValue.value
    offset = decodedValue.offset
  }

  return { value: values, offset }
}

function readCustomV18(payload, offset) {
  const [_customType, afterCustomType] = readUInt8(payload, offset)
  const decodedLength = readCompressedIntV18(payload, afterCustomType)
  const length = decodedLength.value

  offset = decodedLength.offset

  if (length < 0) {
    throw new Error('negative Protocol18 custom value length')
  }

  if (offset + length > payload.length) {
    throw new Error('truncated Protocol18 custom value')
  }

  return {
    value: payload.slice(offset, offset + length),
    offset: offset + length
  }
}

function readStringV18(payload, offset) {
  const decodedLength = readCompressedIntV18(payload, offset)
  const length = decodedLength.value

  offset = decodedLength.offset

  if (length < 0) {
    throw new Error('negative Protocol18 string length')
  }

  if (offset + length > payload.length) {
    throw new Error('truncated Protocol18 string')
  }

  return [payload.slice(offset, offset + length).toString('utf8'), offset + length]
}

function readCompressedIntV18(payload, offset) {
  let value = 0
  let shift = 0

  while (true) {
    if (offset >= payload.length) {
      throw new Error('truncated Protocol18 compressed integer')
    }

    const byte = payload[offset]

    offset += 1
    value += (byte & 0x7f) * Math.pow(2, shift)

    if (byte < 0x80) {
      return { value, offset }
    }

    shift += 7

    if (shift > 53) {
      throw new Error('Protocol18 compressed integer is too large')
    }
  }
}

function readUInt8(payload, offset) {
  if (offset + 1 > payload.length) {
    throw new Error('truncated byte')
  }

  return [payload.readUInt8(offset), offset + 1]
}

function readUInt16LE(payload, offset) {
  if (offset + 2 > payload.length) {
    throw new Error('truncated Protocol18 short')
  }

  return [payload.readUInt16LE(offset), offset + 2]
}

function readInt16LE(payload, offset) {
  if (offset + 2 > payload.length) {
    throw new Error('truncated Protocol18 short')
  }

  return [payload.readInt16LE(offset), offset + 2]
}

function readFloatLE(payload, offset) {
  if (offset + 4 > payload.length) {
    throw new Error('truncated Protocol18 float')
  }

  return [payload.readFloatLE(offset), offset + 4]
}

function readDoubleLE(payload, offset) {
  if (offset + 8 > payload.length) {
    throw new Error('truncated Protocol18 double')
  }

  return [payload.readDoubleLE(offset), offset + 8]
}

function formatDictionaryKey(value) {
  if (Buffer.isBuffer(value)) {
    return value.toString('hex')
  }

  if (Array.isArray(value)) {
    return JSON.stringify(value.map(formatDictionaryKey))
  }

  if (value != null && typeof value === 'object') {
    return JSON.stringify(value)
  }

  return String(value)
}

module.exports = Protocol16
