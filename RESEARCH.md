# RESEARCH.md — FitTrack Pro 1.0

Research notes behind the technical choices in this release. Each item states what was decided, why,
and what the honest limitation is. Version numbers and feature support change over time; verify
before relying on any of them for a new release.

## 1. On-device food recognition

| Option | Size | Licence | Verdict |
| --- | --- | --- | --- |
| Transformers.js + `Xenova/swin-fine-tuned-food101` (Food-101, 101 classes) | ~93 MB quantised model | Apache-2.0 (model card) | Not bundled |
| Cloud vision model with a user-owned key | 0 MB | provider terms | Chosen as the optional path |
| Manual entry | 0 MB | — | Always available default |

**Why Food-101 was not bundled:** a 93 MB download in a PWA that must install on an iPhone over
mobile data is a poor trade for a classifier that returns a single dish name out of 101 classes and
no portion size. The feature the product needs is "how much of what", not "which of 101 dishes".
Bundling it would also inflate the precache and slow every first install.

**What the AI path does instead:** the photo is downscaled on device (max edge 1024 px) and
re-encoded as JPEG through a `<canvas>`, which drops EXIF/GPS/device metadata. The bytes are then
sent directly from the browser to the provider the user configured, with the user's own API key.
There is no FitTrack server, no proxy and no shared key. Every numeric result is labelled as an
estimate and must be confirmed manually before it enters the diary.

**Gemini API:** `generativelanguage.googleapis.com/v1beta/models/<model>:generateContent` accepts
inline base64 images and supports `generationConfig.responseMimeType: "application/json"`. A free
tier exists with rate limits; the default model name in the app is `gemini-2.0-flash` and the user
can change it. If the free tier changes, the user's key simply stops working — the app surfaces the
error and manual entry keeps working.

## 2. Barcode scanning

`BarcodeDetector` is not implemented in Safari on iOS (and is behind flags/limited on several
browsers). Relying on it would ship a button that does nothing on the primary target device.
Decision: a barcode is a **manually typed field** on a food, with the option documented in Settings.
Open Food Facts lookups were considered but not enabled by default because of attribution and rate
limits; no network dependency is introduced in this release.

## 3. Storage

IndexedDB via a small typed wrapper (`src/db`). Schema v2 adds `active`, `routines`, `recipes`,
`measurements`, `recovery`, `planner` and `photos` while keeping every v1 store. The upgrade handler
only creates missing stores/indexes, so existing records are preserved. `fake-indexeddb` drives the
tests in Node.

## 4. Nutrition data

The built-in food library holds ~60 foods with per-100 g values compiled from USDA FoodData Central
(SR Legacy) reference tables, rounded. These are **approximations**, not verified product labels, and
every record carries `verified: false` plus a visible source note. Nutrients are nullable: a value
that is not known stays `null` and is excluded from totals, which are then marked as a minimum
("partial") instead of silently counting as zero.

## 5. Exercise library and programming

~109 exercises across chest, back, shoulders, arms, legs, core and conditioning, with Hebrew and
English names, setup, execution, common mistakes, safety notes and alternatives. The target of 150+
was not met at release; quality and correctness of cues were prioritised over count. The tests
assert that every exercise has unique ids, complete text, valid muscle ids and only existing
alternatives.

Built-in programs: PPL (3 sessions), Upper/Lower (2), Full Body, beginner strength, home bodyweight,
calisthenics, weighted calisthenics, dumbbell-only and boxing conditioning. Every program references
only existing exercise ids (asserted by tests).

## 6. Timer correctness

Intervals are computed from wall-clock timestamps, never from a counter incremented by
`setInterval`. Mobile Safari throttles or suspends intervals when the screen locks; a counter would
drift or stop. `intervalSnapshot(config, elapsedMs)` is pure and covered by tests, so the boxing
timer and the rest timer behave identically whether the tab was active or not.

## 7. Backup format

A single JSON document:

```json
{ "format": "fittrack-pro-backup", "version": 1, "dbVersion": 2, "stores": { "weights": [] } }
```

`parseBackup` validates the format and version before anything is written; a restore replaces the
stores atomically in one transaction. Unsupported future versions are rejected rather than guessed.

## 8. Deliberately not done

- No backend, accounts, payments or analytics.
- No cloud sync; backup files are the transfer mechanism.
- No photos of food stored — the scanner shows the image only in the current session.
- No automatic step import (HealthKit/Google Fit need native permissions); steps are entered
  manually.
- No bundled AI model, for the reasons in §1.


## 1.1 research — free multimodal models (checked 2026-12-04)

The scanner stays bring-your-own-key and manual by default. For the optional cloud mode the
relevant question is which vision models can read a meal photo **without a payment method**.

| Option | Free allowance (as published) | Card required | Notes |
| --- | --- | --- | --- |
| Google Gemini API (AI Studio) | Free tier for the current Flash / Flash-Lite family and Gemma | No | Free-tier prompts may be used to improve Google products; limits are per project and shown in AI Studio |
| OpenRouter `:free` vision models | 20 req/min, 50 req/day (1,000/day after a one-off 10-credit purchase) | No | The free roster rotates; structured JSON is less reliable than Gemini |
| Groq | 30 req/min, 1,000 req/day on its hosted open models | No | Vision support depends on the specific hosted model |
| NVIDIA NIM / Cloudflare Workers AI | Daily credit/neuron allowance | No | Good for experiments; not wired into this app |

Sources: <https://aistudio.google.com/docs/rate-limits>, <https://aistudio.google.com/docs/pricing>,
<https://byoklist.com/guides/openrouter-free-models>, <https://continuumcode.ai/guides/free-llm-api/>.

**Decision.** Keep Gemini as the only built-in cloud provider because it accepts an image plus a
strict JSON schema in one request and has a genuine no-card free tier. The default model is the
rolling `gemini-flash-latest` alias (the previous hard-coded `gemini-2.0-flash` is being retired),
and the model name stays editable in Settings so a future rename does not require a new build.
OpenRouter remains a documented alternative; adding it would mean teaching the provider layer a
second JSON contract, which is deliberately out of scope for 1.1.

### Data licensing

- **Open Food Facts** (optional barcode lookup) is ODbL-licensed, user-contributed data. Products
  are imported as `verified: false` with the source string shown, and the app displays the
  attribution. No branded values are invented; a missing product shows "not found".
- **Built-in foods** remain rounded USDA SR Legacy reference values. Composite Israeli dishes are
  labelled "(הערכה)" and carry a separate household-recipe source string.
- **Exercises** are original descriptions written for this project; no third-party illustrations
  were copied, so no image licence is implicated.
