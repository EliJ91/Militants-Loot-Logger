const IGNORED_ITEM_IDS = new Set([
  'QUESTITEM_TOKEN_SMUGGLER'
])

const IGNORED_ITEM_NAMES = new Set([
  "smuggler's coin"
])

function normalizeItemId(itemId) {
  return String(itemId ?? '').trim().toUpperCase()
}

function normalizeItemName(itemName) {
  return String(itemName ?? '').trim().toLowerCase()
}

function shouldIgnoreItem({ itemId, itemName } = {}) {
  return IGNORED_ITEM_IDS.has(normalizeItemId(itemId)) ||
    IGNORED_ITEM_NAMES.has(normalizeItemName(itemName))
}

module.exports = shouldIgnoreItem
