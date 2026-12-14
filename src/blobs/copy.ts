import { promises as fs } from 'fs'

import path from 'path'
import { readFile } from '../util/fs'
import { PathResolver } from '../util/partitions'
import { BlobEntry } from './entry'

export async function copyBlobs(entries: Iterable<BlobEntry>, pathResolver: PathResolver, destDir: string) {
  let promises = Array.from(entries).map(async entry => {
    let srcPath = entry.partPath.resolve(pathResolver)

    // Symlinks are created at build time, not copied
    let stat = await fs.lstat(srcPath)
    if (stat.isSymbolicLink()) {
      return
    }

    let patched: string | undefined

    // Some files need patching
    if (entry.partPath.relPath.endsWith('.xml')) {
      let xml = await readFile(srcPath)
      // Fix Qualcomm XMLs
      if (xml.startsWith('<?xml version="2.0"')) {
        patched = xml.replace(/^<\?xml version="2.0"/, '<?xml version="1.0"')
      } else if (xml.startsWith('/*')) {
        patched = xml
          .split('\n')
          .map(line => {
            switch (line) {
              case '/*':
                return '<!--'
              case ' */':
                return '-->'
              default:
                return line
            }
          })
          .join('\n')
      }
    }

    let outPath = path.join(destDir, entry.partPath.asPseudoPath())
    await fs.mkdir(path.dirname(outPath), { recursive: true })

    if (patched !== undefined) {
      await fs.writeFile(outPath, patched)
    } else {
      await fs.copyFile(srcPath, outPath, fs.constants.COPYFILE_FICLONE)
    }
  })
  await Promise.all(promises)
}
