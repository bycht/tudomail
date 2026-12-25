import { createHash, randomUUID, verify, type KeyLike } from 'node:crypto'

// Electron's BoringSSL accepts the digest name "sha256" but rejects the
// OpenSSL alias "rsa-sha256". Scope this adapter to mailauth's DKIM verifier.
// The verifier already checks the public key type and the signature algorithm.
export default {
  createHash,randomUUID,
  verify(algorithm:string|null,data:Buffer,key:KeyLike,signature:Buffer){
    return verify(algorithm==='rsa-sha256'?'sha256':algorithm,data,key,signature)
  },
}
