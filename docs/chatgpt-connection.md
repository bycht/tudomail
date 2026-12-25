# Check the ChatGPT connection on Windows

In **Settings → AI actions → Subscription**, choose **Continue with ChatGPT** and approve access in the browser. Leave the existing-mail checkbox clear to exclude earlier mail. Connecting enables automatic processing of eligible new messages. When the queue is idle, **Test with a sample email** uses a small amount of plan usage for one built-in example. It does not add a card to your mailbox.

## Connection path

The browser returns to a loopback callback. Tudo Mail exchanges the authorization code, verifies the signed identity against OpenAI's public keys, checks the granted scope and requires an exact visible `gpt-6.3-astra` entry in that account's catalog. If the selected model saved by an older version differs, the app repeats the catalog check before sending any message to the model. These steps, token refresh, streamed inference and revocation all use the same isolated [Electron session](https://www.electronjs.org/docs/latest/api/session#sesfetchinput-init). The system handles proxy selection. No proxy address or account credentials are embedded in the application.

The plan connection follows the OpenAI [sign-in](https://developers.openai.com/siwc/token-sharing-open-source/sign-in) and [model selection](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference) guides. The official OpenAI API key connection checks the same exact model ID in the API key catalog. Both paths send structured Responses requests and reject output attributed to another model. No alternate provider, local model or billing path is tried. A usage limit in a streamed event pauses work even when the HTTP response itself succeeded.

## Public network check

From the repository with dependencies installed, run `node node_modules/electron/cli.js scripts/ai-network.cjs`. This compares the Electron system connection and Node's default connection without any login, mailbox or inference request. The script exits successfully if all three system checks pass.

| Check | Expected response |
| --- | --- |
| OpenID configuration | HTTP 200 with the expected public key URL |
| Public keys | HTTP 200 with an RSA key |
| Models without a token | HTTP 401 with a JSON error |

An HTML error page during the public key check can stop login before any model request. A working public network check alone cannot establish plan eligibility. After the user approves the connection, the model request must return an authorized catalog. Consult [OpenAI's error guide](https://developers.openai.com/siwc/token-sharing-open-source/errors-and-recovery) for account and workspace restrictions.

Run `node --experimental-strip-types --test tests/accounts.test.ts` for the synthetic sign-in, identity, model pinning, legacy connections, streaming and revocation tests. To troubleshoot a particular launch, setting `BREEZE_PLAN_CHECK=1` for that process prints local step labels and outcome codes to standard output. This diagnostic is off by default. Keep authorization links, tokens, addresses and mail out of bug reports.
