const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const test = require('node:test')

const TerminalStatusDisplay = require('../src/terminal-status-display')

class MockOutput extends EventEmitter {
  constructor() {
    super()
    this.columns = 100
    this.isTTY = true
    this.rows = 30
    this.writes = []
  }

  write(value) {
    this.writes.push(String(value))
    return true
  }
}

test('reserves a fixed header while output scrolls underneath it', () => {
  const output = new MockOutput()
  const lines = [
    'AO Loot Logger',
    '',
    'Upload username: test',
    'Logging status: ACTIVE',
    '',
    '[S] Start',
    '[D] Stop',
    '[U] Username',
    '[R] Restart',
    '[Ctrl+C] Exit',
    '',
    'Albion status: DETECTED',
    ''
  ]
  const display = new TerminalStatusDisplay({ getLines: () => lines, output })

  assert.equal(display.init(), true)
  const initialOutput = output.writes.join('')

  assert.match(initialOutput, /\u001b\[14;30r/)
  assert.match(initialOutput, /\u001b\[1;1H\u001b\[2KAO Loot Logger/)
  assert.match(initialOutput, /\u001b\[14;1H$/)

  output.writes = []
  display.refresh()
  assert.equal(output.writes[0], '\u001b7')
  assert.equal(output.writes.at(-1), '\u001b8')

  output.writes = []
  output.rows = 35
  output.emit('resize')
  assert.match(output.writes.join(''), /\u001b\[14;35r/)

  display.close()
  assert.equal(display.isActive, false)
})
