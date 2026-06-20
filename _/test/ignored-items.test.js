const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')

const shouldIgnoreItem = require('../src/ignored-items')
const LootLogger = require('../src/loot-logger')

test('hidden ignore list recognizes Smuggler\'s Coin by ID or name', () => {
  assert.equal(shouldIgnoreItem({ itemId: 'QUESTITEM_TOKEN_SMUGGLER' }), true)
  assert.equal(shouldIgnoreItem({ itemName: "Smuggler's Coin" }), true)
  assert.equal(shouldIgnoreItem({ itemName: "SMUGGLER'S COIN" }), true)
  assert.equal(shouldIgnoreItem({ itemId: 'T8_2H_HOLYSTAFF' }), false)
})

test('ignored items are omitted from the saved loot log', async () => {
  const originalCwd = process.cwd()
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-loot-ignore-'))
  const originalInfo = console.info
  console.info = () => {}

  try {
    process.chdir(directory)
    const filename = LootLogger.start()

    LootLogger.writeNow({
      date: new Date('2026-05-29T22:33:14.000Z'),
      itemId: 'QUESTITEM_TOKEN_SMUGGLER',
      quantity: 500,
      itemName: "Smuggler's Coin",
      lootedBy: { playerName: 'Quazars', guildName: 'Militant', allianceName: 'GOOP' },
      lootedFrom: { playerName: 'Target', guildName: 'Other Guild', allianceName: 'Other Alliance' }
    })

    LootLogger.writeNow({
      date: new Date('2026-05-29T22:33:15.000Z'),
      itemId: 'T8_2H_HOLYSTAFF',
      quantity: 1,
      itemName: 'Elder\'s Holy Staff',
      lootedBy: { playerName: 'Quazars', guildName: 'Militant', allianceName: 'GOOP' },
      lootedFrom: { playerName: 'Target', guildName: 'Other Guild', allianceName: 'Other Alliance' }
    })

    await LootLogger.closeAsync()
    const content = fs.readFileSync(path.join(directory, filename), 'utf8')

    assert.doesNotMatch(content, /Smuggler's Coin/)
    assert.doesNotMatch(content, /QUESTITEM_TOKEN_SMUGGLER/)
    assert.match(content, /Elder's Holy Staff/)
  } finally {
    if (LootLogger.isActive) await LootLogger.closeAsync()
    process.chdir(originalCwd)
    console.info = originalInfo
    fs.rmSync(directory, { recursive: true, force: true })
  }
})
