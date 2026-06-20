module.exports = {
  sea: true,
  targets: ['node24-win-x64'],
  assets: ['node_modules/cap/build/Release/cap.node'],
  ignore: [
    'test/**',
    'node_modules/**/test/**',
    'node_modules/**/tests/**'
  ]
}
