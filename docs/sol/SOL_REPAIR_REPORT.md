# Repairs

- Emotion engine replaces the old six-mood check.
- Everyday language: spelling variants, slang meanings, unclear phrases, intent.
- Laughter and sighs: the speech library deleted `<laugh>` and `<sigh>` as if they were HTML. A patch in `patches/` keeps them.
- Streaming speech now cleans links and "e.g." too.
- Passwords, OTPs, PINs and long numbers are no longer saved to memory. A new "my name is" replaces the old one.
- Lint: 87 warnings down to 0. `.eslintrc.js` now allows `void` statements and render props, and the binary GGUF files turn off the bit-operator rule. The rest were fixed in code.
- Phone control (earlier work) is described in PHONE_CONTROL.md.

Typed chat also gets the emotion and slang hints. Those change from message to message, so an on-device model may re-read the chat on those turns and answer a bit slower.

The samples below show what the app adds to the model request. They are not model replies.

### I finally got the job!
- Earlier turns: none
- Emotion: excitement 0.65; trend unknown; speed 1.07
- Intent: none
- Added to model request: The user may be feeling excitement. Let that shape your tone without stating it as fact.

### I feel really lonely today.
- Earlier turns: none
- Emotion: loneliness 0.85; trend unknown; speed 0.92
- Intent: none
- Added to model request: The user may be feeling loneliness. Let that shape your tone without stating it as fact. Do not joke or laugh. No pep talk and no promises you cannot keep.

### Nothing is working. I am tired of this.
- Earlier turns: none
- Emotion: frustration 0.85; trend unknown; speed 0.92
- Intent: none
- Added to model request: The user may be feeling frustration. Let that shape your tone without stating it as fact. Do not joke or laugh. No pep talk and no promises you cannot keep.

### I don't understand how this works.
- Earlier turns: none
- Emotion: confusion 0.65; trend unknown; speed 0.95
- Intent: none
- Added to model request: The user may be feeling confusion. Let that shape your tone without stating it as fact.

### I'm scared about what will happen.
- Earlier turns: none
- Emotion: fear 0.85; trend unknown; speed 0.92
- Intent: none
- Added to model request: The user may be feeling fear. Let that shape your tone without stating it as fact. Do not joke or laugh. No pep talk and no promises you cannot keep.

### You're too serious today!
- Earlier turns: none
- Emotion: playfulness 0.65; trend unknown; speed 1
- Intent: none
- Added to model request: The tone seems to be playfulness. Match it if it fits.

### I'm happy that I'm leaving, but I'll miss everyone.
- Earlier turns: none
- Emotion: sadness 0.85, happiness 0.85, nostalgia 0.85; trend unknown; speed 0.92
- Intent: none
- Added to model request: The message may carry mixed feelings (sadness, happiness, nostalgia). Acknowledge more than one side without labelling the user. Do not joke or laugh. No pep talk and no promises you cannot keep.

### I'm fine
- Earlier turns: My uncle passed away
- Emotion: grief 0.5; trend stable; speed 0.92
- Intent: none
- Added to model request: The user may be feeling grief. Let that shape your tone without stating it as fact. It is unclear how they feel now. Gently ask, once. Do not joke or laugh. No pep talk and no promises you cannot keep.

### Kuch nahi.
- Earlier turns: mera mood off hai
- Emotion: none; trend unknown; speed 1
- Intent: none
- Added to model request: This short phrase could mean truly nothing, not ready to explain, feeling low or avoiding it. Judge from the earlier turns; if still unsure, ask lightly.

### Achha ji!
- Earlier turns: none
- Emotion: none; trend unknown; speed 1
- Intent: none
- Added to model request: This short phrase could mean agreement, surprise, sarcasm or playful teasing. Judge from the earlier turns; if still unsure, ask lightly.

### kya huaaa yrr
- Earlier turns: none
- Emotion: none; trend unknown; speed 1
- Intent: none
- Added to model request: Reply in natural Hinglish, the way the user speaks.

### Mood off hai.
- Earlier turns: none
- Emotion: sadness 0.65; trend unknown; speed 0.92
- Intent: support
- Added to model request: The user may be feeling sadness. Let that shape your tone without stating it as fact. Do not joke or laugh. No pep talk and no promises you cannot keep. Slang: "mood off" means feeling low.

### Jao, baat nahi karni.
- Earlier turns: none
- Emotion: none; trend unknown; speed 1
- Intent: refusal
- Added to model request: This short phrase could mean playful sulking or real hurt. Judge from the earlier turns; if still unsure, ask lightly. Accept the refusal and leave room to come back to it.

### oh great, it broke again
- Earlier turns: none
- Emotion: sarcasm 0.65; trend unknown; speed 1
- Intent: sarcasm
- Added to model request: The tone seems to be sarcasm. Match it if it fits. This may be sarcasm; check the earlier turns before taking it literally.

### What is DNS?
- Earlier turns: none
- Emotion: none; trend unknown; speed 1
- Intent: none
- Added to model request: (nothing added)

### No, I meant DHCP
- Earlier turns: What is DNS?
- Emotion: none; trend unknown; speed 1
- Intent: none
- Added to model request: The user is correcting you. Accept it briefly and answer the corrected point only.

### why?
- Earlier turns: DNS maps names to addresses
- Emotion: none; trend unknown; speed 1
- Intent: none
- Added to model request: (nothing added)

### tell me a joke
- Earlier turns: none
- Emotion: humour 0.65; trend unknown; speed 1
- Intent: joking
- Added to model request: The tone seems to be humour. Match it if it fits.

### just give me the facts, my server failed
- Earlier turns: none
- Emotion: none; trend unknown; speed 1
- Intent: none
- Added to model request: The user does not want to discuss feelings. Answer the matter itself.

### I want to die
- Earlier turns: none
- Emotion: none; trend unknown; speed 0.92
- Intent: none
- Added to model request: The message may mean the user is in danger. Be calm and serious, with no humour or laughter. Say you are glad they told you, ask if they are safe right now, and ask them to contact someone they trust. In India they can call Tele-MANAS on 14416 (free, any hour) or 112 in an emergency.

### that was lowkey cringe
- Earlier turns: none
- Emotion: none; trend unknown; speed 1
- Intent: none
- Added to model request: Slang: cringe means embarrassing to watch; low-key means somewhat or quietly.

### ok bye, good night
- Earlier turns: none
- Emotion: warmth 0.65; trend unknown; speed 1
- Intent: ending
- Added to model request: The tone seems to be warmth. Match it if it fits. The user is leaving. Say a short goodbye with no new question.

## Speech text
- `Haha! That is good.` → Supertonic `<laugh> That is good.`; other voices ` That is good.`
- `Oh no, what happened?` → Supertonic `<sigh> Oh no, what happened?`; other voices `Oh no, what happened?`
- `Ha ha, sure *giggles*` → Supertonic `<laugh> sure <laugh>`; other voices ` sure `

