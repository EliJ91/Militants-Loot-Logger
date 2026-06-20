const path = require('path')

// The CMD launcher starts in its own directory. Preserve that behavior when
// Windows launches the packaged executable from Explorer or another folder.
process.chdir(path.dirname(process.execPath))

require('../src/index')
