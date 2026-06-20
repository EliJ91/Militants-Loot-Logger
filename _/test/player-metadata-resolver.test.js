const assert = require('node:assert/strict')
const http = require('node:http')
const test = require('node:test')

const {
  PlayerMetadataResolver
} = require('../src/player-metadata-resolver')

test('fills missing guild and alliance from an exact player match', async (context) => {
  let requests = 0
  const server = http.createServer((request, response) => {
    requests += 1
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({
      players: [
        { Name: 'BhrennohAlt', GuildName: 'Wrong', AllianceName: 'Wrong' },
        { Name: 'Bhrennoh', GuildName: 'Militant', AllianceName: 'GOOP' }
      ]
    }))
  })

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  context.after(() => server.close())

  const resolver = new PlayerMetadataResolver({
    endpoint: 'http://127.0.0.1:' + server.address().port + '/search'
  })
  const first = { playerName: 'Bhrennoh' }
  const second = { playerName: 'Bhrennoh' }

  await Promise.all([resolver.resolve(first), resolver.resolve(second)])

  assert.deepEqual(first, {
    playerName: 'Bhrennoh',
    guildName: 'Militant',
    allianceName: 'GOOP'
  })
  assert.deepEqual(second, first)
  assert.equal(requests, 1)
})

test('does not replace metadata captured directly from Albion', async () => {
  const resolver = new PlayerMetadataResolver({ endpoint: 'http://127.0.0.1:1' })
  const player = {
    playerName: 'Bhrennoh',
    guildName: 'Militant',
    allianceName: 'GOOP'
  }

  await resolver.resolve(player)

  assert.equal(resolver.requests.size, 0)
  assert.equal(player.guildName, 'Militant')
})
