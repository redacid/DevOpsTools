// Creates the Ed25519 key pair that signs releases.
//   public key  -> resources/release-signing.pub.pem (commit it: the app verifies updates with it)
//   private key -> $1 or ~/.config/devopstools/release-signing.key.pem (mode 600, never commit)
// Then store the private key as the RELEASE_SIGNING_KEY secret of the GitHub repository.
import { generateKeyPairSync } from 'crypto'
import { existsSync, mkdirSync, writeFileSync } from 'fs'
import { homedir } from 'os'
import { dirname, join } from 'path'

const priv = process.argv[2] ?? join(homedir(), '.config', 'devopstools', 'release-signing.key.pem')
const pub = 'resources/release-signing.pub.pem'
if (existsSync(priv) || existsSync(pub)) {
  console.error(`Refusing to overwrite ${existsSync(priv) ? priv : pub}; move it away first.`)
  process.exit(1)
}
const { publicKey, privateKey } = generateKeyPairSync('ed25519')
mkdirSync(dirname(priv), { recursive: true, mode: 0o700 })
writeFileSync(priv, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })
writeFileSync(pub, publicKey.export({ type: 'spki', format: 'pem' }))
console.log(`Private key: ${priv}
Public key:  ${pub} (commit this file)

Store the private key in GitHub so CI can sign releases:
  gh secret set RELEASE_SIGNING_KEY --repo redacid/DevOpsTools < ${priv}

Keep a backup of the private key somewhere safe: if it is lost, releases can't be signed with
the key that installed apps trust, and users would have to update manually once.`)
