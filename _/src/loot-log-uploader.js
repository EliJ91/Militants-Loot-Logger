const http = require('http')
const https = require('https')

const Config = require('./config')

function uploadLootLog({ username, lootLogText, originalFileName }) {
  return requestUpload(Config.LOOT_LOG_UPLOAD_ENDPOINT, {
    username,
    lootLogText,
    originalFileName
  })
}

function requestUpload(endpoint, { username, lootLogText, originalFileName }) {
  const body = JSON.stringify({
    username,
    lootLogText,
    originalFileName
  })
  const url = new URL(endpoint)
  const transport = url.protocol === 'https:' ? https : http

  return new Promise((resolve, reject) => {
    const request = transport.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: `${url.pathname}${url.search}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body)
        },
        timeout: Config.LOOT_LOG_UPLOAD_TIMEOUT_MS
      },
      (response) => {
        const chunks = []

        response.on('data', (chunk) => chunks.push(chunk))

        response.on('end', () => {
          const responseText = Buffer.concat(chunks).toString('utf8')
          const responseBody = parseJson(responseText)

          if (response.statusCode < 200 || response.statusCode >= 300) {
            const error = new Error(
              `API returned HTTP ${response.statusCode}${
                responseText ? `: ${responseText}` : ''
              }`
            )
            error.statusCode = response.statusCode
            error.endpoint = endpoint

            return reject(error)
          }

          resolve(responseBody ?? {})
        })
      }
    )

    request.on('timeout', () => {
      request.destroy(new Error('API request timed out'))
    })

    request.on('error', reject)
    request.write(body)
    request.end()
  })
}

function parseJson(text) {
  if (!text) {
    return null
  }

  try {
    return JSON.parse(text)
  } catch (error) {
    return null
  }
}

module.exports = uploadLootLog
