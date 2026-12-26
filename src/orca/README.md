# Avatar picker credits

Picker code adapted from [stablyai/orca@74da4904](https://github.com/stablyai/orca/tree/74da4904af1e04cdeaad44a70a9176225fd363ba). Copyright (c) 2026 Lovecast Inc. See [MIT terms](LICENSE.txt).

`catalog.ts` keeps the outfit IDs from `src/shared/bots/avatars/bot-avatar-outfit.ts` and a lighter background palette. The illustrations and accessories in `../profiles/characters/` are original Tudo Mail SVG drawings inspired by the application's envelope and the coloured Kubai icons. They render offline without Orca's image sheets. Old sheet IDs resolve to new characters when displayed.

The profile editor adapts Orca's `BotPictureCarousel.tsx`, `BotPicturePicker.tsx`, `BotPictureLook.tsx`, `AvatarGenerateFace.tsx` and `avatar-generation-requests.ts` from `src/renderer/src/components/bots/avatars/`. The local square crop in `../profiles/avatarImage.ts` comes from `bot-avatar-square.ts` and `bot-avatar-upload.ts`.

`desktop/avatars/` adapts the prompt, CLI invocation, parsing and output handling in Orca's `src/shared/avatar-generation/` and `src/main/avatar-generation/`. Tudo Mail integrates Codex and Grok. It uses a separate request per profile, a local suggestion, and explicit selection before saving an image.
