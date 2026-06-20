const ANSI_PATTERN = /\u001b\[[0-?]*[ -/]*[@-~]/g

class TerminalStatusDisplay {
  constructor({ getLines, output = process.stdout }) {
    this.getLines = getLines
    this.output = output
    this.isActive = false
    this.onResize = () => this.resetAndRender()
  }

  init() {
    if (!this.output.isTTY) {
      return false
    }

    this.isActive = true
    this.output.on('resize', this.onResize)
    this.resetAndRender()
    return true
  }

  refresh() {
    if (!this.isActive) {
      return
    }

    const layout = this.getLayout()
    this.output.write('\u001b7')
    this.renderHeader(layout)
    this.output.write('\u001b8')
  }

  resetAndRender() {
    if (!this.isActive) {
      return
    }

    const layout = this.getLayout()
    this.output.write('\u001b[r\u001b[2J\u001b[H')
    this.output.write(`\u001b[${layout.scrollTop};${layout.rows}r`)
    this.renderHeader(layout)
    this.output.write(`\u001b[${layout.scrollTop};1H`)
  }

  renderHeader({ headerLines, headerHeight, columns }) {
    for (let row = 1; row <= headerHeight; row += 1) {
      const line = fitLine(headerLines[row - 1] ?? '', columns)
      this.output.write(`\u001b[${row};1H\u001b[2K${line}`)
    }
  }

  getLayout() {
    const rows = Math.max(Number(this.output.rows) || 30, 3)
    const columns = Math.max(Number(this.output.columns) || 80, 20)
    const headerLines = this.getLines()
    const headerHeight = Math.min(headerLines.length, rows - 2)

    return {
      columns,
      headerHeight,
      headerLines,
      rows,
      scrollTop: headerHeight + 1
    }
  }

  close() {
    if (!this.isActive) {
      return
    }

    this.output.removeListener('resize', this.onResize)
    this.output.write('\u001b[r')
    this.isActive = false
  }
}

function fitLine(line, columns) {
  const text = String(line)
  const visibleText = text.replace(ANSI_PATTERN, '')

  if (visibleText.length < columns) {
    return text
  }

  return `${visibleText.slice(0, Math.max(columns - 3, 1))}...`
}

module.exports = TerminalStatusDisplay
