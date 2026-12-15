# 0006: Browser speech recognition behind informed consent

Date: 2026-12-15 · Status: Accepted

## Context

Voice is the fastest way to unload, but free on-device transcription in the browser (Whisper via
WebAssembly) needs a large model download and is slow on mid-range phones. The Web Speech API is
free and fast, but Chrome sends audio to Google and Safari to Apple.

## Decision

Use the Web Speech API only after a one-time notice that names who processes the audio. Store the
consent with a notice version; changing the notice text requires bumping the version so people see
it again. Hide the button where the API doesn't exist (e.g. Firefox).

## Consequences

- Voice works today at ₹0; Mindspace itself never receives audio.
- Audio does leave the device via the browser vendor, which the notice states plainly.
- Revisit with on-device transcription once it performs on mid-range phones.
