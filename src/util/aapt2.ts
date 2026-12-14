import assert from 'assert'
import { spawnAsync } from './process'

// Subset of an APK manifest that adevtool needs. GrapheneOS gets this from a patched aapt2
// ("dump brief-package-info"); this is derived from the stock "aapt2 dump xmltree" output instead,
// with the same semantics.
export interface BriefPackageInfo {
  packageName: string
  versionCode: number
  targetSdk: number
  // permission-trees are a part of this list since permission-tree is a subtype of permission
  permission: string[]
  permissionGroup: string[]
  usesPermission: string[]
  contentProviderAuthority: string[]
  usesLibrary: string[]
  optionalUsesLibrary: string[]
  library: string[]
}

interface XmlTreeElement {
  name: string
  attrs: Map<string, string>
  children: XmlTreeElement[]
}

const ANDROID_NS = 'http://schemas.android.com/apk/res/android:'

let briefPackageInfoCache = new Map<string, Promise<BriefPackageInfo>>()

export async function getBriefPackageInfo(aapt2: string, sdkVersion: string, apkPath: string) {
  let cached = briefPackageInfoCache.get(apkPath)
  if (cached === undefined) {
    cached = loadBriefPackageInfo(aapt2, parseInt(sdkVersion), apkPath)
    briefPackageInfoCache.set(apkPath, cached)
  }
  return await cached
}

async function loadBriefPackageInfo(aapt2: string, sdkVersion: number, apkPath: string) {
  let out = await spawnAsync(aapt2, ['dump', 'xmltree', '--file', 'AndroidManifest.xml', apkPath])
  let manifest = parseXmlTree(out)
  assert(manifest.name === 'manifest', apkPath)

  let resources: ResourceValues | null = null
  let resolve = async (value: string) => {
    let id = parseReference(value)
    if (id === null) {
      return value
    }
    // dumping the whole resource table is expensive, it's needed only in rare cases
    resources ??= await dumpResourceValues(aapt2, apkPath)
    return assertDefined(resources.resolve(id, sdkVersion), `${apkPath}: unresolved reference ${value}`)
  }

  let packageName = parseStringValue(assertDefined(manifest.attrs.get('package'), apkPath))
  let versionCodeMajor = parseIntValue(manifest.attrs.get(ANDROID_NS + 'versionCodeMajor') ?? '0')
  let versionCode = parseIntValue(assertDefined(manifest.attrs.get(ANDROID_NS + 'versionCode'), apkPath))

  let bpi: BriefPackageInfo = {
    packageName,
    versionCode: versionCodeMajor * 2 ** 32 + (versionCode >>> 0),
    targetSdk: 0,
    permission: [],
    permissionGroup: [],
    usesPermission: [],
    contentProviderAuthority: [],
    usesLibrary: [],
    optionalUsesLibrary: [],
    library: [],
  }

  let getName = (el: XmlTreeElement) => {
    let name = el.attrs.get(ANDROID_NS + 'name')
    assert(name !== undefined, `${apkPath}: <${el.name}> without android:name`)
    let value = parseStringValue(name)
    assert(value.length > 0, `${apkPath}: <${el.name}> with empty android:name`)
    return value
  }

  for (let child of manifest.children) {
    switch (child.name) {
      case 'permission':
      case 'permission-tree':
        bpi.permission.push(getName(child))
        break
      case 'permission-group':
        bpi.permissionGroup.push(getName(child))
        break
      case 'uses-permission':
      case 'uses-permission-sdk-23':
      case 'uses-permission-sdk-m': {
        let maxSdk = child.attrs.get(ANDROID_NS + 'maxSdkVersion')
        if (maxSdk !== undefined && parseIntValue(await resolve(maxSdk)) < sdkVersion) {
          break
        }
        bpi.usesPermission.push(getName(child))
        break
      }
      case 'uses-sdk': {
        let targetSdk = child.attrs.get(ANDROID_NS + 'targetSdkVersion')
        bpi.targetSdk = targetSdk === undefined ? sdkVersion : parseIntValue(targetSdk)
        break
      }
      case 'application':
        for (let appChild of child.children) {
          switch (appChild.name) {
            case 'provider': {
              let authorities = assertDefined(appChild.attrs.get(ANDROID_NS + 'authorities'), apkPath)
              let value = parseStringValue(await resolve(authorities))
              assert(value.length > 0, apkPath)
              bpi.contentProviderAuthority.push(...value.split(';'))
              break
            }
            case 'uses-library': {
              let required = appChild.attrs.get(ANDROID_NS + 'required')
              if (required === undefined || parseBoolValue(required)) {
                bpi.usesLibrary.push(getName(appChild))
              } else {
                bpi.optionalUsesLibrary.push(getName(appChild))
              }
              break
            }
            case 'library':
              bpi.library.push(getName(appChild))
              break
          }
        }
        break
    }
  }
  return bpi
}

// Parses "aapt2 dump xmltree" output, e.g.:
// N: android=http://schemas.android.com/apk/res/android (line=2)
//   E: manifest (line=2)
//     A: http://schemas.android.com/apk/res/android:versionCode(0x0101021b)=1
//     A: package="com.example" (Raw: "com.example")
//       E: uses-sdk (line=7)
function parseXmlTree(out: string): XmlTreeElement {
  let root: XmlTreeElement | null = null
  // stack of [indent, element]
  let stack: [number, XmlTreeElement][] = []

  for (let line of out.split('\n')) {
    let m = /^( *)([NEAT]): (.*)$/.exec(line)
    if (m === null) {
      continue
    }
    let indent = m[1].length
    let kind = m[2]
    let rest = m[3]

    if (kind === 'E') {
      let name = rest.replace(/ \(line=\d+\)$/, '')
      let el: XmlTreeElement = { name, attrs: new Map(), children: [] }
      while (stack.length > 0 && stack[stack.length - 1][0] >= indent) {
        stack.pop()
      }
      if (stack.length === 0) {
        assert(root === null, 'multiple root elements')
        root = el
      } else {
        stack[stack.length - 1][1].children.push(el)
      }
      stack.push([indent, el])
    } else if (kind === 'A') {
      let am = /^(.+?)(?:\(0x[0-9a-f]{8}\))?=(.*)$/.exec(rest)
      assert(am !== null, line)
      while (stack.length > 0 && stack[stack.length - 1][0] >= indent) {
        stack.pop()
      }
      assert(stack.length > 0, line)
      stack[stack.length - 1][1].attrs.set(am[1], am[2])
    }
  }
  return assertDefined(root, 'no root element in xmltree output')
}

function parseReference(value: string): number | null {
  let m = /^@(0x[0-9a-f]{8})$/.exec(value)
  return m === null ? null : parseInt(m[1], 16)
}

function parseStringValue(value: string) {
  let m = /^"(.*)" \(Raw: ".*"\)$/.exec(value) ?? /^"(.*)"$/.exec(value)
  assert(m !== null, `not a string value: ${value}`)
  return m[1]
}

function parseIntValue(value: string) {
  let res = Number(value)
  assert(Number.isInteger(res), `not an integer value: ${value}`)
  return res
}

function parseBoolValue(value: string) {
  assert(value === 'true' || value === 'false', `not a boolean value: ${value}`)
  return value === 'true'
}

class ResourceValues {
  // resource ID -> list of [config, value]
  constructor(private readonly values: Map<number, [string, string][]>) {}

  // Picks the value whose config best matches a device with the given SDK version: either the
  // default config or an SDK-version-only config, preferring the highest matching version. This is a
  // simplification of ConfigDescription matching that is sufficient for manifest attributes.
  resolve(id: number, sdkVersion: number): string | undefined {
    let best: [number, string] | undefined
    for (let [config, value] of this.values.get(id) ?? []) {
      let configSdk: number
      if (config === '') {
        configSdk = 0
      } else {
        let m = /^v(\d+)$/.exec(config)
        if (m === null) {
          continue
        }
        configSdk = parseInt(m[1])
        if (configSdk > sdkVersion) {
          continue
        }
      }
      if (best === undefined || configSdk > best[0]) {
        best = [configSdk, value]
      }
    }
    return best?.[1]
  }
}

async function dumpResourceValues(aapt2: string, apkPath: string) {
  let out = await spawnAsync(aapt2, ['dump', 'resources', apkPath])
  let values = new Map<number, [string, string][]>()
  let cur: [string, string][] | null = null
  for (let line of out.split('\n')) {
    let rm = /^\s+resource (0x[0-9a-f]{8}) /.exec(line)
    if (rm !== null) {
      cur = []
      values.set(parseInt(rm[1], 16), cur)
      continue
    }
    let vm = /^\s+\((.*?)\) (.*)$/.exec(line)
    if (vm !== null && cur !== null) {
      cur.push([vm[1], vm[2]])
    }
  }
  return new ResourceValues(values)
}

function assertDefined<T>(value: T | undefined | null, message: string): T {
  assert(value !== undefined && value !== null, message)
  return value
}
