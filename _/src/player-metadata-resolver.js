const http = require('http')
const https = require('https')

const Logger = require('./utils/logger')

const DEFAULT_ENDPOINT =
  'https://gameinfo.albiononline.com/api/gameinfo/search'

class PlayerMetadataResolver {
  constructor({ endpoint = DEFAULT_ENDPOINT, timeoutMs = 3500 } = {}) {
    this.endpoint = endpoint
    this.timeoutMs = timeoutMs
    this.requests = new Map()
    this.pending = new Set()
  }

  resolve(player) {
    if (!player?.playerName || player.guildName || player.allianceName) {
      return Promise.resolve(player)
    }

    const key = player.playerName.toLowerCase()
    let request = this.requests.get(key)

    if (!request) {
      request = this.lookup(player.playerName)
      this.requests.set(key, request)
      this.pending.add(request)
      request.finally(() => this.pending.delete(request))
    }

    return request.then((metadata) => {
      if (metadata && !player.guildName && !player.allianceName) {
        player.guildName = metadata.guildName
        player.allianceName = metadata.allianceName
      }

      return player
    })
  }

  async waitForPending() {
    await Promise.allSettled([...this.pending])
  }

  async lookup(playerName) {
    try {
      const url = new URL(this.endpoint)
      url.searchParams.set('q', playerName)
      const body = await requestJson(url, this.timeoutMs)
      const matches = (body.players ?? []).filter(
        (player) => player.Name?.toLowerCase() === playerName.toLowerCase()
      )
      const match = matches.sort(compareMatches)[0]

      if (!match) {
        return null
      }

      return {
        guildName: match.GuildName || '',
        allianceName: match.AllianceName || ''
      }
    } catch (error) {
      Logger.debug('player metadata lookup failed', {
        playerName,
        message: error.message
      })
      return null
    }
  }
}

function compareMatches(left, right) {
  const leftHasGuild = left.GuildName ? 1 : 0
  const rightHasGuild = right.GuildName ? 1 : 0

  return rightHasGuild - leftHasGuild ||
    Number(right.KillFame ?? 0) - Number(left.KillFame ?? 0)
}

function requestJson(url, timeoutMs) {
  const transport = url.protocol === 'https:' ? https : http

  return new Promise((resolve, reject) => {
    const request = transport.get(
      url,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'AO-Loot-Logger-Local'
        },
        timeout: timeoutMs
      },
      (response) => {
        const chunks = []
        response.on('data', (chunk) => chunks.push(chunk))
        response.on('end', () => {
          if (response.statusCode < 200 || response.statusCode >= 300) {
            return reject(new Error('HTTP ' + response.statusCode))
          }

          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
          } catch (error) {
            reject(error)
          }
        })
      }
    )

    request.on('timeout', () => request.destroy(new Error('request timed out')))
    request.on('error', reject)
  })
}

module.exports = new PlayerMetadataResolver()
module.exports.PlayerMetadataResolver = PlayerMetadataResolver
