import assert from 'assert'
import path from 'path'
import { PartPath } from '../blobs/file-list'
import { DeviceConfig } from '../config/device'
import { SystemState } from '../config/system-state'
import { BriefPackageInfo } from '../util/aapt2'
import { mapSet } from '../util/data'
import { isDirectory } from '../util/fs'
import { log } from '../util/log'
import { Partition, PathResolver } from '../util/partitions'

export interface BriefApkInfo {
  briefPackageInfo: BriefPackageInfo
  apkPath: string
}

export interface ApkProcessorResult {
  packageNameMapping: Map<string, string>
  presentBasePackages: Set<string>
  allPackageNames: Set<string>
}

export async function processApks(
  config: DeviceConfig,
  infos: BriefApkInfo[],
  sdkVersion: string,
  pathResolver: PathResolver,
  customState: SystemState,
) {
  let packageInclusions = config.package_inclusions
  let packageExclusions = new Set(
    config.package_exclusions.concat(config.installable_packages, customState.apkPackageNames),
  )

  let allPackageNames = new Set<string>()

  let sdkVersionNum = parseInt(sdkVersion)

  // Stock packages are checked against package_inclusions to flag unknown packages, newer versions
  // and new uses-permissions for review
  for (let bpiExt of infos) {
    let bpi = bpiExt.briefPackageInfo
    let pkgName = bpi.packageName
    assert(!allPackageNames.has(pkgName))
    allPackageNames.add(pkgName)

    let inclusionConfig = packageInclusions[pkgName]
    if (inclusionConfig === undefined) {
      if (!packageExclusions.has(pkgName)) {
        log(
          'included unknown package: ' +
            pkgName +
            ' ' +
            (pathResolver.backResolve(bpiExt.apkPath)?.asPseudoPath() ?? bpiExt.apkPath),
        )
      }
      continue
    }

    let maxVersionStr = inclusionConfig.max_known_version
    if (maxVersionStr !== undefined) {
      let maxVersion = maxVersionStr === 'auto' ? sdkVersionNum : parseInt(maxVersionStr)
      if (bpi.versionCode > maxVersion) {
        log(`${bpi.packageName} version (${bpi.versionCode}) is greater than the max_known_version (${maxVersion})`)
      }
      let knownUsesPerms = new Set(
        (inclusionConfig.include_uses_permissions ?? []).concat(
          inclusionConfig.pregrantable_permissions ?? [],
          inclusionConfig.remove_permissions ?? [],
        ),
      )
      let unknownPerms = bpi.usesPermission.filter(p => !knownUsesPerms.has(p))
      if (unknownPerms.length > 0) {
        unknownPerms.sort()
        log(`${pkgName} has unknown uses-permissions:`)
        for (let p of unknownPerms) {
          log('      - ' + p)
        }
      }
    }
  }

  let apkToInfoMap = new Map<string, BriefPackageInfo>()

  for (let apkInfo of infos) {
    mapSet(apkToInfoMap, apkInfo.apkPath, apkInfo.briefPackageInfo)
  }

  let uniqueApks = new Set(config.unique_base_apks)
  let uniqueApexes = new Set(config.unique_base_apexes)

  let packageNameMapping = new Map<string, string>()
  let presentBasePackages = new Set<string>()

  for (let [part, filePaths] of Object.entries(customState.partitionFiles)) {
    for (let relPath of filePaths) {
      if (relPath.endsWith('.apk') && !relPath.startsWith('overlay/') && relPath !== 'framework/framework-res.apk') {
        let pseudoPath = path.join(part, relPath)
        if (uniqueApks.has(pseudoPath)) {
          continue
        }
        let apkMapping = config.apk_map[pseudoPath]
        if (apkMapping === undefined) {
          let pkgInfo = apkToInfoMap.get(pathResolver.resolve(part as Partition, relPath))
          if (pkgInfo === undefined) {
            log('unknown base APK: ' + pseudoPath)
          } else {
            presentBasePackages.add(pkgInfo.packageName)
          }
          continue
        }
        let stockApkPath = PartPath.fromPseudoPath(apkMapping.stock_os_path).resolve(pathResolver)
        let stockInfo = apkToInfoMap.get(stockApkPath)
        if (stockInfo === undefined) {
          let altStockOsPaths = apkMapping.alt_stock_os_paths
          if (altStockOsPaths !== undefined) {
            for (let stockPath of altStockOsPaths) {
              stockInfo = apkToInfoMap.get(PartPath.fromPseudoPath(stockPath).resolve(pathResolver))
              if (stockInfo !== undefined) {
                break
              }
            }
          }
        }
        if (stockInfo === undefined) {
          log('no stock equivalent for base APK ' + pseudoPath)
          continue
        }

        if (stockInfo.packageName !== apkMapping.aosp_apk_name) {
          packageNameMapping.set(stockInfo.packageName, apkMapping.aosp_apk_name)
        }
        presentBasePackages.add(apkMapping.aosp_apk_name)
      }

      let unpackedApexesPrefix = pathResolver.getUnpackedApexDir() + '/'
      let apkInApex = infos.filter(info => info.apkPath.startsWith(unpackedApexesPrefix))

      if (relPath.endsWith('.apex') || relPath.endsWith('.capex')) {
        let pseudoPath = path.join(part, relPath)
        if (uniqueApexes.has(pseudoPath)) {
          continue
        }
        let foundStockApex = false
        // Whether the build replaces a stock Google APEX with its AOSP variant, in which case
        // the Google package names of APKs inside it are mapped to AOSP ones. Builds that ship
        // the stock Google APEXes keep the stock package names.
        let mapGooglePkgNames = false
        let apexMapping = config.apex_map[pseudoPath]
        let unpackedStockApex: string
        if (apexMapping !== undefined) {
          let stockPath = PartPath.fromPseudoPath(apexMapping.stock_os_path)
          unpackedStockApex = pathResolver.resolveUnpackedApexPath(stockPath.partition, stockPath.relPath)
          foundStockApex = await isDirectory(unpackedStockApex)
          if (!foundStockApex) {
            log('invalid APEX mapping for ' + pseudoPath)
          }
          mapGooglePkgNames = path.basename(stockPath.relPath) !== path.basename(relPath)
        } else {
          unpackedStockApex = pathResolver.resolveUnpackedApexPath(part as Partition, relPath)
          foundStockApex = await isApexOrCapexDir(unpackedStockApex)
          if (!foundStockApex) {
            let name = path.basename(relPath)
            let prefix = 'com.android.'
            if (name.startsWith(prefix)) {
              let googleName = 'com.google.android.' + name.substring(prefix.length)
              unpackedStockApex = pathResolver.resolveUnpackedApexPath(
                part as Partition,
                relPath.slice(0, -name.length) + googleName,
              )
              foundStockApex = await isApexOrCapexDir(unpackedStockApex)
              mapGooglePkgNames = foundStockApex
            }
          }
        }
        if (!foundStockApex) {
          log('unknown APEX ' + pseudoPath)
          continue
        }
        let prefix = unpackedStockApex + '/'
        apkInApex
          .filter(info => info.apkPath.startsWith(prefix))
          .forEach(info => {
            let pkgName = info.briefPackageInfo.packageName
            let googlePrefix = 'com.google.android.'
            if (mapGooglePkgNames && pkgName.startsWith(googlePrefix)) {
              let aospPkgName = 'com.android.' + pkgName.substring(googlePrefix.length)
              packageNameMapping.set(pkgName, aospPkgName)
              presentBasePackages.add(aospPkgName)
            } else {
              presentBasePackages.add(pkgName)
            }
          })
      }
    }
  }

  return {
    packageNameMapping,
    presentBasePackages,
    allPackageNames,
  } as ApkProcessorResult
}

async function isApexOrCapexDir(path: string) {
  if (await isDirectory(path)) {
    return true
  }
  let suffix = '.apex'
  assert(path.endsWith(suffix))
  return await isDirectory(path.slice(0, -suffix.length) + '.capex')
}
