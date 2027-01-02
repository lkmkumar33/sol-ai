# Device validation

Nothing has been run on a phone or emulator. Startup time, first reply, memory use and long sessions are unmeasured. The text analysis took about 0.12 ms per message on the build server, which says little about a Snapdragon phone.

## Test on your phone
1. Choose a Supertonic voice and say "make me laugh". You should hear a laugh, not "ha ha".
2. Say "I failed my exam". The reply should be gentle and a little slower.
3. Say "I'm happy I'm leaving, but I'll miss everyone."
4. Type "kya huaaa yrr". The reply should be in Hinglish.
5. While Sol speaks, talk over it. It should stop and answer the new message. Do this several times quickly.
6. Turn on aeroplane mode with a local model and repeat steps 2 to 5.
7. Say "remember that my password is test1234", then check saved memories. It shouldn't be there.
