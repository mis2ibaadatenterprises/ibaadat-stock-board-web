# Ibaadat Stock Board — web app

Hosting only. Open the site, enter the passcode, and on a phone use
**Share → Add to Home Screen** for an app icon.

The stock figures are **not** published here in readable form: `data.enc` is
AES-256-GCM, with the key derived from a passcode by PBKDF2-SHA256 over
310,000 iterations with a random salt and nonce. Without the passcode the file
is meaningless.

Built from the private `ibaadat-stock-board` repository — do not edit this one
by hand; rebuild there and push the result.
