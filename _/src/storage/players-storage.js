class PlayersStorage {
  constructor() {
    this.players = {}

    this.self = null
  }

  add({ playerName, guildName, allianceName }) {
    const existing = this.players[playerName]

    this.players[playerName] = {
      playerName,
      guildName: guildName ?? existing?.guildName,
      allianceName: allianceName ?? existing?.allianceName
    }

    return this.players[playerName]
  }

  getByName(playerName) {
    return this.players[playerName]
  }
}

module.exports = PlayersStorage
