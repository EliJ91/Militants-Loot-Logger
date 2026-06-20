const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')

const LootLogger = require('../src/loot-logger')
const LOG_HEADER = 'timestamp_utc;looted_by__alliance;looted_by__guild;looted_by__name;item_id;item_name;quantity;looted_from__alliance;looted_from__guild;looted_from__name'
const LOG_ROW = "2026-06-18T20:00:00.000Z;GOOP;Militant;Bhrennoh;T8_2H_HOLYSTAFF_CRYSTAL@3;Elder's Exalted Staff;1;TEST;Enemy Guild;EnemyPlayer"

test('defaults to the live Militant webapp API', () => {
  delete process.env.AO_LOOT_API_URL
  delete require.cache[require.resolve('../src/config')]

  assert.equal(
    require('../src/config').LOOT_LOG_UPLOAD_ENDPOINT,
    'https://maeljnrgffgrljqusnre.supabase.co/functions/v1/loot-logs'
  )
})

test('writes the exact semicolon file consumed by the Militant webapp', async () => {
  const originalCwd = process.cwd()
  const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-loot-format-test-'))

  try {
    process.chdir(tempDirectory)
    const logFileName = LootLogger.start()
    LootLogger.writeNow({
      date: new Date('2026-06-18T20:00:00.000Z'),
      itemId: 'T8_2H_HOLYSTAFF_CRYSTAL@3',
      itemName: "Elder's Exalted Staff",
      lootedBy: {
        allianceName: 'GOOP',
        guildName: 'Militant',
        playerName: 'Bhrennoh'
      },
      lootedFrom: {
        allianceName: 'TEST',
        guildName: 'Enemy Guild',
        playerName: 'EnemyPlayer'
      },
      quantity: 1
    })
    await LootLogger.closeAsync()

    assert.equal(
      fs.readFileSync(path.join(tempDirectory, logFileName), 'utf8'),
      `${LOG_HEADER}\n${LOG_ROW}\n`
    )
  } finally {
    process.chdir(originalCwd)
    fs.rmSync(tempDirectory, { recursive: true, force: true })
  }
})

test('uploads username, filename, and lootLogText using the Militant webapp contract', async (context) => {
  let receivedBody
  const server = http.createServer((request, response) => {
    const chunks = []
    request.on('data', (chunk) => chunks.push(chunk))
    request.on('end', () => {
      receivedBody = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      response.writeHead(200, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify({ bundleId: 'bundle-test', insertedEvents: 1 }))
    })
  })

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  context.after(() => server.close())

  const { port } = server.address()
  process.env.AO_LOOT_API_URL = `http://127.0.0.1:${port}/api/loot-logs`
  delete require.cache[require.resolve('../src/config')]
  delete require.cache[require.resolve('../src/loot-log-uploader')]
  const uploadLootLog = require('../src/loot-log-uploader')
  const lootLogText = `${LOG_HEADER}\n${LOG_ROW}\n`
  const result = await uploadLootLog({
    lootLogText,
    originalFileName: 'TESTLOG.txt',
    username: 'Bhrennoh'
  })

  assert.deepEqual(receivedBody, {
    lootLogText,
    originalFileName: 'TESTLOG.txt',
    username: 'Bhrennoh'
  })
  assert.deepEqual(result, {
    bundleId: 'bundle-test',
    insertedEvents: 1
  })
})


