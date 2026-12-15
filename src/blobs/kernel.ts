import assert from 'assert'
import { createWriteStream } from 'fs'
import * as fs from 'fs/promises'
import os from 'os'
import path from 'path'
import { pipeline } from 'stream/promises'
import { getHostBinPath, OS_CHECKOUT_DIR } from '../config/paths'
import { getPayloadBinOffset } from '../frontend/source'
import { isDirectory, isFile } from '../util/fs'
import { log } from '../util/log'
import { Partition, PathResolver } from '../util/partitions'
import { spawnAsync } from '../util/process'
import { VendorDirectories } from './build'

export const KERNEL_DIR_RELATIVE_PATH = 'stock-kernel'

export async function copyKernel(pathResolver: PathResolver, dirs: VendorDirectories) {
  let dstDir = path.join(dirs.out, KERNEL_DIR_RELATIVE_PATH)
  await fs.mkdir(dstDir)
  await copyKernelInner(pathResolver, dstDir)
}

export async function copyKernelInner(pathResolver: PathResolver, dstDir: string) {
  let copies: Promise<void>[] = []

  let imageLz4 = pathResolver.resolve(Partition.Boot, 'kernel')
  copies.push(fs.copyFile(imageLz4, path.join(dstDir, 'Image.lz4'), fs.constants.COPYFILE_EXCL))

  let vendorBootParitition = Partition.VendorKernelBoot
  if (!(await isDirectory(pathResolver.resolve(vendorBootParitition)))) {
    assert(await isDirectory(pathResolver.resolve(Partition.VendorBoot)))
    vendorBootParitition = Partition.VendorBoot
  }

  let dtb = pathResolver.resolve(vendorBootParitition, 'dtb')
  copies.push(fs.copyFile(dtb, path.join(dstDir, 'extracted.dtb'), fs.constants.COPYFILE_EXCL))

  copies.push(copyDtbo(path.join(pathResolver.basePath, 'dtbo.img'), path.join(dstDir, 'dtbo.img')))
  {
    let srcDir = pathResolver.resolve(Partition.VendorDlkm, 'etc')
    for (let de of await fs.readdir(srcDir, { withFileTypes: true })) {
      if (!de.name.endsWith('.cfg')) {
        continue
      }
      assert(de.isFile(), de.name)
      let srcPath = path.join(srcDir, de.name)
      copies.push(fs.copyFile(srcPath, path.join(dstDir, de.name), fs.constants.COPYFILE_EXCL))
    }
  }

  for (let part of [
    ...(vendorBootParitition === Partition.VendorKernelBoot ? [Partition.SystemDlkm] : []),
    Partition.VendorDlkm,
    vendorBootParitition,
  ]) {
    let relPath
    switch (part) {
      case Partition.VendorKernelBoot:
        relPath = 'vendor_ramdisk00__unpacked/lib/modules'
        break
      case Partition.VendorBoot:
        relPath = 'vendor_ramdisk01__unpacked/lib/modules'
        break
      default:
        relPath = 'lib/modules'
    }
    let srcDir = pathResolver.resolve(part, relPath)
    for (let de of await fs.readdir(srcDir, { withFileTypes: true })) {
      if (de.isDirectory()) {
        assert(de.name === '16k' || de.name === '16k-mode', de.name)
        continue
      }
      assert(de.isFile(), de.name)
      let srcPath = path.join(srcDir, de.name)
      if (de.name.endsWith('.ko')) {
        let dstPath = path.join(dstDir, de.name)
        if (await isFile(dstPath)) {
          continue
        }
        await fs.copyFile(srcPath, dstPath, fs.constants.COPYFILE_EXCL)
        await fs.chmod(dstPath, 0o666)
      } else if (de.name === 'modules.load' || de.name == 'modules.blocklist') {
        let skipCopy = false
        if (part === vendorBootParitition && de.name === 'modules.load') {
          await fs.copyFile(srcPath, path.join(dstDir, de.name), fs.constants.COPYFILE_EXCL)
          skipCopy = part === Partition.VendorBoot
        }
        if (!skipCopy) {
          await fs.copyFile(srcPath, path.join(dstDir, part + '.' + de.name), fs.constants.COPYFILE_EXCL)
        }
      } else {
        switch (de.name) {
          case 'modules.alias':
          case 'modules.dep':
          case 'modules.softdep':
            // auto-generated files
            break
          default:
            log('copyKernel: unexpected file: ' + srcPath)
        }
      }
    }
  }
  await Promise.all(copies)

  await copy16kKernel(pathResolver, dstDir)
}

// Copies a dtbo partition image without the padding after its DT table
async function copyDtbo(srcPath: string, dstPath: string) {
  let dtboStat = await fs.stat(srcPath)
  assert(dtboStat.isFile())
  let fileHandle = await fs.open(srcPath, 'r')
  try {
    let buf = Buffer.alloc(4)
    let { bytesRead } = await fileHandle.read(buf, 0, 4, 4)
    assert(bytesRead === 4)
    let dtboSize = buf.readUInt32BE()
    assert(dtboSize > 8 && dtboSize < dtboStat.size, srcPath)
    let srcStream = fileHandle.createReadStream({ start: 0, end: dtboSize - 1 })
    let dstStream = createWriteStream(dstPath)
    await pipeline(srcStream, dstStream)
  } finally {
    await fileHandle.close()
  }
}

export const KERNEL_16K_DIR_NAME = '16kb'

// Devices with the 16K page size developer option ship a second, 16K page size kernel: its image
// and dtbo only in the boot OTA that the developer option applies (an incremental OTA from the
// stock boot.img and dtbo.img), its modules in the vendor_boot "16K" ramdisk fragment and in
// vendor_dlkm/lib/modules/16k-mode, and its init.insmod configs in vendor_dlkm/etc/16kb. Lay them
// out like a kernel prebuilt directory's 16kb subdirectory, for PRODUCT_16K_DEVELOPER_OPTION.
async function copy16kKernel(pathResolver: PathResolver, kernelDir: string) {
  let ota16k = pathResolver.resolve(Partition.Vendor, 'boot_otas/boot_ota_16k.zip')
  if (!(await isFile(ota16k))) {
    return
  }
  let dstDir = path.join(kernelDir, KERNEL_16K_DIR_NAME)
  await fs.mkdir(dstDir)

  let tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'adevtool-16k-'))
  try {
    let otaOut = path.join(tmpDir, 'ota')
    await fs.mkdir(otaOut)
    for (let source of ['boot.img', 'dtbo.img']) {
      assert(await isFile(path.join(pathResolver.basePath, source)), 'missing stock ' + source)
    }
    await spawnAsync(
      await getHostBinPath('ota_extractor'),
      [
        '-payload',
        ota16k,
        '-payload_offset',
        (await getPayloadBinOffset(ota16k)).toString(),
        '-input_dir',
        pathResolver.basePath,
        '-output_dir',
        otaOut,
        '-partitions',
        'boot,dtbo',
      ],
      s => s.includes('INFO:ota_extractor.cc') || s.length === 0,
    )

    let bootOut = path.join(tmpDir, 'boot')
    await spawnAsync(path.join(OS_CHECKOUT_DIR, 'system/tools/mkbootimg/unpack_bootimg.py'), [
      '--boot_img',
      path.join(otaOut, 'boot.img'),
      '--out',
      bootOut,
    ])
    await fs.copyFile(path.join(bootOut, 'kernel'), path.join(dstDir, 'Image.lz4'), fs.constants.COPYFILE_EXCL)
    await copyDtbo(path.join(otaOut, 'dtbo.img'), path.join(dstDir, 'dtbo.img'))
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true })
  }

  // vendor_boot "16K" fragment: lib/modules/<kernel release>_16k/
  let fragment = await fs.readlink(pathResolver.resolve(Partition.VendorBoot, 'vendor-ramdisk-by-name/ramdisk_16K'))
  let fragmentModulesDir = pathResolver.resolve(
    Partition.VendorBoot,
    path.basename(fragment) + '__unpacked/lib/modules',
  )
  let releaseDirs = await fs.readdir(fragmentModulesDir)
  assert(releaseDirs.length === 1 && releaseDirs[0].endsWith('_16k'), fragmentModulesDir)
  let fragmentDir = path.join(fragmentModulesDir, releaseDirs[0])
  let fragmentModules: string[] = []
  for (let name of await fs.readdir(fragmentDir)) {
    if (name.endsWith('.ko')) {
      fragmentModules.push(name)
      await copyModule(path.join(fragmentDir, name), path.join(dstDir, name))
    }
  }
  fragmentModules.sort()
  await fs.writeFile(path.join(dstDir, 'vendor_boot.modules'), fragmentModules.join('\n') + '\n')
  await fs.copyFile(path.join(fragmentDir, 'modules.load'), path.join(dstDir, 'vendor_boot.modules.load'))

  // second stage modules, loaded through the 16kb init.insmod configs
  let secondStageDir = pathResolver.resolve(Partition.VendorDlkm, 'lib/modules/16k-mode')
  for (let name of await fs.readdir(secondStageDir)) {
    let src = path.join(secondStageDir, name)
    if (name.endsWith('.ko')) {
      await copyModule(src, path.join(dstDir, name))
    } else {
      assert(name === 'modules.load', src)
      await fs.copyFile(src, path.join(dstDir, 'vendor_dlkm.16k-mode.modules.load'))
    }
  }

  let cfgDir = pathResolver.resolve(Partition.VendorDlkm, 'etc/16kb')
  for (let name of await fs.readdir(cfgDir)) {
    assert(name.endsWith('.cfg'), name)
    await fs.copyFile(path.join(cfgDir, name), path.join(dstDir, name), fs.constants.COPYFILE_EXCL)
  }
}

// A module can be both in the vendor_boot fragment and on vendor_dlkm, as identical files
async function copyModule(src: string, dst: string) {
  if (await isFile(dst)) {
    let [a, b] = await Promise.all([fs.readFile(src), fs.readFile(dst)])
    assert(a.equals(b), 'different copies of ' + path.basename(dst))
    return
  }
  await fs.copyFile(src, dst, fs.constants.COPYFILE_EXCL)
  await fs.chmod(dst, 0o666)
}
