# Phone Control

Open the drawer, tap Phone Control, turn on "Sol AI Phone Control" in accessibility settings, then allow contacts and phone.

## Hands-free
Turn on "Hands-free in voice mode" on the Phone Control screen, then start voice mode in chat.
Say a command from the list below. Calls and messages wait for "yes" within 30 seconds.
It works while Sol is on screen. When another app opens, voice mode ends and you start it again.
There is no wake word. Longer requests are answered as normal chat.

## Commands
- open YouTube / YouTube kholo
- call Ravi / Ravi ko call karo / answer call / call kaat do
- send whatsapp to Ravi saying ... / reply to Ravi saying ...
- who messaged me / read messages from Ravi / check my email
- remind me at 5 pm to ... / remind me in 10 minutes to ...
- distance to Karnal bus stand

Longer requests go to the model you picked. It is less reliable than the commands above.

## Limits
- Phone must be unlocked. Only the Answer and End buttons work on the lock screen.
- Sol cannot hear or talk during a phone call.
- Reading covers what is visible on screen. Opening a chat marks it as read.
- Sol does not watch for new messages or mail by itself.
- Writing email replies is left to the model and is untested.

## Installing when Play Protect blocks it
Play Protect in India blocks accessibility apps installed from a browser, WhatsApp or a file manager.
Install from a computer instead, with USB debugging on:

    adb install -r app-prod-release.apk

If the accessibility switch is greyed out: Settings, Apps, Sol AI, three dots, Allow restricted settings.

## Your own signing key (do this before sharing the APK)
Without it, the build uses a debug key that is in the source code, so anyone could sign a fake update.

    keytool -genkeypair -v -keystore solai-release-key.keystore -alias solai_key_alias -keyalg RSA -keysize 4096 -validity 10000
    base64 -w0 solai-release-key.keystore

In GitHub repository secrets add SOL_KEYSTORE_BASE64, SOL_STORE_PASSWORD and SOL_KEY_PASSWORD.
Keep the key file private and backed up. Never commit it.
The first install with the new key needs the old app removed, which erases its chats and downloaded models.
