// Writes dist/SHA256SUMS (a "# devopstools <version>" line, then sha256sum lines) for the release files and dist/SHA256SUMS.sig, a base64 Ed25519
// signature of it made with the private key in $RELEASE_SIGNING_KEY (PEM).
import { createHash, createPrivateKey, sign } from 'crypto'
import { readdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

const key = process.env.RELEASE_SIGNING_KEY
if (!key) {
  console.error('RELEASE_SIGNING_KEY is not set')
  process.exit(1)
}
const dir = process.argv[2] ?? 'dist'
const files = readdirSync(dir)
  .filter((f) => /\.(deb|rpm|AppImage)$/.test(f))
  .sort()
if (!files.length) {
  console.error(`No packages in ${dir}`)
  process.exit(1)
}
const version = JSON.parse(readFileSync('package.json', 'utf8')).version
// The version is part of the signed text, so an old signed list can't be passed off as new.
const sums =
  `# devopstools ${version}\n` +
  files
    .map(
      (f) =>
        `${createHash('sha256')
          .update(readFileSync(join(dir, f)))
          .digest('hex')}  ${f}\n`
    )
    .join('')
writeFileSync(join(dir, 'SHA256SUMS'), sums)
const sig = sign(null, Buffer.from(sums), createPrivateKey(key)).toString('base64')
writeFileSync(join(dir, 'SHA256SUMS.sig'), sig + '\n')
console.log(sums + `Signed ${files.length} files`)
