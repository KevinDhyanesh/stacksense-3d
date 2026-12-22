# Public demo website: design

**Why.** The project needs a link anyone can open. The local app cannot be hosted as it is: the AI key, the
accounts file and the localhost-only API must never be on a public server.

**Approach (chosen).** A static build of the same app, switched on with `VITE_DEMO=1`. There is no server,
no key and no accounts. The normal build and `npm run dev` do not change.

**Not chosen.** Hosting the API too (strangers could use up the AI quota, and real accounts would need a
database), or a separate demo app (two copies to keep in step).

**What a visitor gets**
- The start page with **Try the demo** in place of **Sign in**, and a line saying what the demo leaves out.
- Everything that runs in the browser: Excel and CSV bills, matching, packing, 3D, loading, replanning.
- Six demo bill pictures show saved readings, and the screen says so. A picture is recognised by its SHA-256, so a saved and renamed copy works too. Any other photo or PDF is refused with a reason.
- New products need their sizes typed in, because the demo does not guess.
- **Exit demo** in place of **Sign out**. No **Add crew**.
- Bills are read in the visitor's browser and never uploaded.

**Checks.** Demo tests assert that no request is made for photos, estimates or accounts. The built files are
searched for `/api/` and key names. A browser run fails if any `/api` request is sent.
