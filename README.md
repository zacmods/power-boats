# Powerboats (Fabric, Minecraft 26.3)

Fuel-powered boats for Minecraft: a runabout speedboat, a racing hydroplane, a jet ski and a cargo motorboat.
See [MODRINTH.md](MODRINTH.md) for the player-facing description (paste it into your Modrinth project page).

![The four powerboats](docs/lineup.png)

## Getting the .jar (GitHub builds it for you)

1. Create a new repository on GitHub (e.g. `powerboats`).
2. On the empty repo's page, click **uploading an existing file** and drag in **everything inside this folder**,
   including the hidden **`.github`** folder (that's the build script).
   - Mac: in Finder press **Cmd + Shift + .** to show hidden folders.
   - Windows: it's visible by default.
   Click **Commit changes**.
3. Open the **Actions** tab. A run called **build** starts automatically and takes about 3–6 minutes.
4. When it shows a green check, open the run and scroll to **Artifacts** → download **powerboats-jar**.
   Unzip it: inside is `powerboats-1.1.2.jar`. That's the mod.

If the Actions tab is empty, the `.github` folder didn't upload. Use **Add file → Create new file**, name it
`.github/workflows/build.yml`, paste the contents of that file from this folder, and commit.

If the build fails (red X), open the run, click the failed **build** step, and copy the error lines.

## Uploading to Modrinth

On modrinth.com: **Create a project** → type **Mod** → upload the `.jar` as a version.
Choose loader **Fabric**, game version **26.3**, and add **Fabric API** as a required dependency.
Use `src/main/resources/assets/powerboats/icon.png` as the project icon and `docs/lineup.png` in the gallery.

## Project layout

- `src/main/java/com/powerboats/`: boats, engine/fuel logic and registration
  - `PowerBoats.java`: the speed, handling and tank numbers for each boat are in the `*_SPEC` lines at the top
  - `PowerBoatEngine.java`: thrust, drift, turning, fuel, sound, wake and fuel gauge
- `src/client/java/com/powerboats/client/`: rendering (`BoatModels.java` is generated)
- `src/main/resources/`: textures, sounds, recipes, language file
- `tools/`: Python scripts that generate the boat models and textures
  (`python3 tools/gen.py && python3 tools/icons.py`; they need Pillow and numpy).
  Edit `tools/boats.py` to reshape or recolor a boat.

## Building locally (optional)

Install a Java 25 JDK, then run `./gradlew build` (or `gradlew.bat build` on Windows). The jar ends up in `build/libs/`.
