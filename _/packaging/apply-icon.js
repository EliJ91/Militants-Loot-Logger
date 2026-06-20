const fs = require('fs')
const path = require('path')
const ResEdit = require('resedit')

const executablePath = process.argv[2]
  ? path.resolve(process.cwd(), process.argv[2])
  : path.resolve(__dirname, '../../LootLogger.exe')
const iconPath = path.resolve(__dirname, 'LootLogger.ico')
const executable = ResEdit.NtExecutable.from(
  fs.readFileSync(executablePath),
  { ignoreCert: true }
)
const resources = ResEdit.NtExecutableResource.from(executable)
const currentIconGroup =
  ResEdit.Resource.IconGroupEntry.fromEntries(resources.entries)[0]
const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(iconPath))

ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
  resources.entries,
  currentIconGroup?.id ?? 1,
  currentIconGroup?.lang ?? 1033,
  iconFile.icons.map((item) => item.data)
)

resources.outputResource(executable)
fs.writeFileSync(executablePath, Buffer.from(executable.generate()))
