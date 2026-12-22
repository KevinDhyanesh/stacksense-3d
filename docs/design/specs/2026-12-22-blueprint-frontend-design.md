# Purple blueprint front end: design

**Why.** The app needed a front end that matches the purple logo: a start page where the 3D world builds itself, a moving grid background that follows the cursor, real 3D models of every loading space, and a sign-in page for warehouse users.

**The one memorable thing.** On the start page the blueprint draws a Tata Ace, line by line, and the real packing engine's plan slides into it box by box. Everything around it stays quiet.

## Look
- Colours, from the logo and the grid picture: ink `#0e0720`, panel `#170d30`, violet `#8b5cf6`, lilac `#c9b5ff`, cyan `#4fe3f5`, magenta `#ff5cc8`. Box colours keep their meaning: heavy magenta, fragile amber, other violet, load now mint.
- Type: Zen Dots for names and headings (the first font picture). The second picture is a paid stock font, so Jura, free and slim, stands in for it. Both are under the Open Font License and are stored in `src/fonts`, so nothing is downloaded.
- Text sits straight on the background, with no pills or badges around it. Outlines are for things you can press or type in, and for the one step to do now.

## Parts
- `src/world/`: floor and ceiling grid shader, stars, cursor glow; the models; the start scene.
- Models are built from each preset's own numbers, so the walls always fit the boxes. Nothing of a model may enter the loading space (tested). Vehicle parts outside the loading space are approximate.
- `src/ui/StartPage.tsx`: start, then sign in. The button works at once, nobody has to wait for the animation.
- `server/auth.ts`: accounts live in the user's own folder on this computer (`~/.stacksense-3d/users.json`), outside the project, because Vite serves project files to the browser. The API answers only pages on this computer. The first person makes the manager account, and a manager adds the others. Passwords are stored as salted scrypt hashes. The session is an HttpOnly cookie that lasts 12 hours. Reading bills needs a sign-in.

## Rules
- Reduced motion: no drift, no drawing, no sliding. Everything is simply there.
- Text contrast at least 4.5:1, visible keyboard focus, buttons on the loading screen at least 44 px high, and the loading screen works on a phone.

## Approaches considered
- **Models:** built in code (chosen: exact fit for any preset, light, no licence question), downloaded models (licence and fit problems), AI-made models (needs a paid account).
- **Sign-in:** local accounts on the existing local server (chosen: works offline), an online service (breaks the run-locally rule), a pretend page (not honest in a review).
