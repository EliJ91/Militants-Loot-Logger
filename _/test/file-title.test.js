const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')

const LootLogger = require('../src/loot-logger')

const HEADER = 'timestamp_utc;looted_by__alliance;looted_by__guild;looted_by__name;item_id;item_name;quantity;looted_from__alliance;looted_from__guild;looted_from__name'


async function withTempDirectory(run) {
  const originalCwd = process.cwd()
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-loot-title-'))
  const originalInfo = console.info
  console.info = () => {}

  try {
    process.chdir(directory)
    await run(directory)
  } finally {
    if (LootLogger.isActive) {
      await LootLogger.closeAsync()
    }
    process.chdir(originalCwd)
    console.info = originalInfo
    fs.rmSync(directory, { recursive: true, force: true })
  }
}

test('sets the title of the next log before logging starts', async () => {
  await withTempDirectory(async (directory) => {
    assert.equal(await LootLogger.setFileName('Militant CTA'), 'Militant CTA.txt')
    assert.equal(LootLogger.nextLogFileName, 'Militant CTA.txt')

    const fileName = LootLogger.start()
    await LootLogger.closeAsync()

    assert.equal(fileName, 'Militant CTA.txt')
    assert.equal(LootLogger.nextLogFileName, null)
    assert.equal(
      fs.readFileSync(path.join(directory, fileName), 'utf8'),
      `${HEADER}\n`
    )
  })
})

test('does not overwrite an existing file when setting a title', async () => {
  await withTempDirectory(async () => {
    fs.writeFileSync('Existing Log.txt', 'keep me')

    await assert.rejects(
      LootLogger.setFileName('Existing Log'),
      /already exists/
    )
    assert.equal(fs.readFileSync('Existing Log.txt', 'utf8'), 'keep me')
  })
})


