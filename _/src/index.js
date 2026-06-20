process.on('uncaughtException', async (error) => {
  console.error(error)
  await new Promise((resolve) => setTimeout(resolve, 25000))
})

process.on('unhandledRejection', async (reason) => {
  console.error(reason)
  await new Promise((resolve) => setTimeout(resolve, 25000))
})

const path = require('path')
const fs = require('fs/promises')
const readline = require('readline')

const { green, red, yellow } = require('./utils/colors')
const AlbionNetwork = require('./network/albion-network')
const Config = require('./config')
const DataHandler = require('./data-handler/data-handler')
const Items = require('./items')
const KeyboardInput = require('./keyboard-input')
const Logger = require('./utils/logger')
const LootLogger = require('./loot-logger')
const Settings = require('./settings')
const TerminalStatusDisplay = require('./terminal-status-display')
const uploadLootLog = require('./loot-log-uploader')

let albionStatus = yellow('WAITING FOR ALBION')
const terminalDisplay = new TerminalStatusDisplay({ getLines: getHeaderLines })

process.on('exit', () => terminalDisplay.close())

main()

async function main() {
  setWindowTitle(Config.TITLE)
  console.info(`${Config.TITLE}\n`)

  if (!Settings.getUsername()) {
    await promptForUsername({
      announceSuccess: false,
      promptReason: 'for Militant webapp uploads'
    })
  }

  if (!terminalDisplay.init()) {
    printCommandHelp()
  }

  await Items.init()

  AlbionNetwork.on('add-listener', (device) => {
    Logger.debug('Listening to network device', { name: device.name })
  })

  AlbionNetwork.on('event-data', DataHandler.handleEventData)
  AlbionNetwork.on('request-data', DataHandler.handleRequestData)
  AlbionNetwork.on('response-data', DataHandler.handleResponseData)

  AlbionNetwork.on('online', () => {
    albionStatus = green('ALBION DETECTED - ready to log')
    terminalDisplay.refresh()
    setWindowTitle(`[ON] ${Config.TITLE}`)

    if (!terminalDisplay.isActive) {
      console.info(`\n\t${green('ALBION DETECTED')} - ready to log.\n`)
    }
  })

  AlbionNetwork.on('offline', () => {
    albionStatus = red('ALBION NOT DETECTED')
    terminalDisplay.refresh()
    setWindowTitle(`[OFF] ${Config.TITLE}`)

    if (!terminalDisplay.isActive) {
      console.info(
        `\n\t${red(
          'ALBION NOT DETECTED'
        )}. Start Albion, then press "${Config.RESTART_NETWORK_FILE_KEY.toUpperCase()}" to check again.\n`
      )
    }
  })

  AlbionNetwork.init()

  KeyboardInput.on('key-pressed', async (key) => {
    const CTRL_C = '\u0003'

    switch (key) {
      case CTRL_C:
        return exit()

      case Config.RESTART_NETWORK_FILE_KEY.toLowerCase():
      case Config.RESTART_NETWORK_FILE_KEY.toUpperCase():
        return restartNetwork()

      case Config.START_LOGGER_FILE_KEY.toLowerCase():
      case Config.START_LOGGER_FILE_KEY.toUpperCase():
        return startLogFile()

      case Config.STOP_LOGGER_FILE_KEY.toLowerCase():
      case Config.STOP_LOGGER_FILE_KEY.toUpperCase():
        return stopLogFile()

      case Config.SET_USERNAME_KEY.toLowerCase():
      case Config.SET_USERNAME_KEY.toUpperCase():
        return setUsername()
    }
  })

  KeyboardInput.init()
  terminalDisplay.refresh()
}

function getHeaderLines() {
  return [
    Config.TITLE,
    '',
    getUsernameStatusMessage(),
    `Logging status: ${LootLogger.isActive ? green('ACTIVE') : yellow('STOPPED')}`,
    '',
    `[${Config.START_LOGGER_FILE_KEY.toUpperCase()}] Start a new loot log`,
    `[${Config.STOP_LOGGER_FILE_KEY.toUpperCase()}] Stop`,
    `[${Config.SET_USERNAME_KEY.toUpperCase()}] Change username`,
    `[${Config.RESTART_NETWORK_FILE_KEY.toUpperCase()}] Restart Albion detection`,
    '[Ctrl+C] Exit',
    '',
    `Albion status: ${albionStatus}`,
    ''
  ]
}

function printCommandHelp() {
  console.info(getHeaderLines().join('\n'))
}

function restartNetwork() {
  console.info('\n\tRestarting Albion detection...\n')
  albionStatus = yellow('CHECKING FOR ALBION')
  terminalDisplay.refresh()
  AlbionNetwork.close()
  AlbionNetwork.init()
  setWindowTitle(Config.TITLE)
}

function setWindowTitle(title) {
  process.stdout.write(
    String.fromCharCode(27) + ']0;' + title + String.fromCharCode(7)
  )
}

function exit() {
  terminalDisplay.close()
  console.info('Exiting...')
  process.exit(0)
}

async function startLogFile() {
  if (LootLogger.isActive) {
    console.info(
      `\n\tA loot log is already active. Press "${Config.STOP_LOGGER_FILE_KEY.toUpperCase()}" to finish it first.\n`
    )
    return
  }

  KeyboardInput.suspend()

  try {
    const title = (
      await askQuestion('\nEnter a title for this loot log: ')
    ).trim()

    if (title) {
      await LootLogger.setFileName(title)
    } else {
      LootLogger.useAutomaticFileName()
    }

    const logFileName = LootLogger.start()
    terminalDisplay.refresh()

    console.info(
      `\n\tLoot logging started. Logs will be written to ${path.join(
        process.cwd(),
        logFileName
      )}.\n`
    )
  } catch (error) {
    console.info(`\n\t${yellow(`Loot logging was not started: ${error.message}.`)}\n`)
  } finally {
    KeyboardInput.resume()
    terminalDisplay.refresh()
  }
}

async function stopLogFile() {
  const logFileName = LootLogger.logFileName

  if (!LootLogger.isActive) {
    console.info(
      `\n\tLoot logging is already stopped. Press "${Config.START_LOGGER_FILE_KEY.toUpperCase()}" to start a new log file.\n`
    )
    return
  }

  await LootLogger.closeAsync()
  terminalDisplay.refresh()

  console.info(
    `\n\tLoot logging stopped. Saved ${path.join(
      process.cwd(),
      logFileName
    )}.\n`
  )

  await uploadSavedLogFile(logFileName)
}

function getUsernameStatusMessage() {
  const username = Settings.getUsername()

  if (username) {
    return `Upload username: ${green(username)}`
  }

  return yellow('No in-game username set for uploads yet.')
}

async function setUsername() {
  const username = await promptForUsername({ useExistingOnEmpty: true })

  if (!username) {
    console.info('\n\tIn-game username was not changed.\n')
  }

  terminalDisplay.refresh()
}

async function uploadSavedLogFile(logFileName) {
  const username = Settings.getUsername() || await promptForUsername({
    promptReason: 'to upload this loot log'
  })

  if (!username) {
    console.info(
      `\t${yellow(
        'Loot log upload skipped because no in-game username was provided.'
      )} Local file was still saved.\n`
    )
    return
  }

  const logFilePath = path.join(process.cwd(), logFileName)

  try {
    const lootLogText = await fs.readFile(logFilePath, 'utf8')
    const response = await uploadLootLog({
      username,
      lootLogText,
      originalFileName: path.basename(logFilePath)
    })

    Logger.info('Loot log uploaded', response)
    console.info(`\t${green(formatUploadSuccessMessage(response))}\n`)
  } catch (error) {
    Logger.warn('Loot log upload failed', { message: error.message })
    console.info(
      `\t${yellow(
        `Loot log upload failed: ${error.message}.`
      )} Local file was still saved.\n`
    )
  }
}

function formatUploadSuccessMessage(response) {
  const fields = formatUploadResponseFields(response)

  if (response.matchedExistingBundle === true) {
    return `Loot log found. Upload merged into existing fight bundle.${fields}`
  }

  return `Loot log uploaded successfully.${fields}`
}

function formatUploadResponseFields(response) {
  const parts = [
    ['bundleId', response.bundleId],
    ['insertedEvents', response.insertedEvents],
    ['updatedEvents', response.updatedEvents],
    ['duplicateEvents', response.duplicateEvents]
  ]
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => `${key}: ${value}`)

  if (parts.length === 0) {
    return ''
  }

  return ` (${parts.join(', ')})`
}

async function promptForUsername({
  announceSuccess = true,
  promptReason = '',
  useExistingOnEmpty = false
} = {}) {
  KeyboardInput.suspend()

  try {
    const existingUsername = Settings.getUsername()
    const answer = (
      await askQuestion(
        `\nEnter your Albion in-game username${
          promptReason ? ` ${promptReason}` : ''
        }${
          useExistingOnEmpty && existingUsername
            ? ` [${existingUsername}]`
            : ''
        }: `
      )
    ).trim()
    const username = answer || (useExistingOnEmpty ? existingUsername : '')

    if (!username) {
      console.info(
        `\n\t${yellow(
          'No username was entered. The local logger will still work, and you will be prompted again before upload.'
        )}\n`
      )
      return null
    }

    if (username !== existingUsername) {
      Settings.setUsername(username)
      if (announceSuccess) {
        console.info(`\n\tSaved in-game username for uploads: ${green(username)}.\n`)
      }
    } else if (announceSuccess) {
      console.info(`\n\tUsing in-game username for uploads: ${green(username)}.\n`)
    }

    return username
  } finally {
    KeyboardInput.resume()
    terminalDisplay.refresh()
  }
}

function askQuestion(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  })

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close()
      resolve(answer)
    })
  })
}



