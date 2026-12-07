# Powerboats (Fabric, Minecraft 26.3)

Fuel-powered boats for Minecraft: a runabout speedboat, a racing hydroplane, a water scooter and a cargo motorboat.
By **ZacMods**. Published on CurseForge.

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
   Unzip it: inside is `powerboats-1.0.2+26.3.jar`. That's the mod.

If the Actions tab is empty, the `.github` folder didn't upload. Use **Add file → Create new file**, name it
`.github/workflows/build.yml`, paste the contents of that file from this folder, and commit.

If the build fails (red X), open the run, click the failed **build** step, and copy the error lines.

## Bedrock Edition

The `bedrock/` folder makes the Bedrock add-on (`Powerboats.mcaddon`, Bedrock 26.60+, no experiments). GitHub tests and builds it on every push: download **powerboats-mcaddon** from the run's *Artifacts*. To build it yourself: `python3 bedrock/build_packs.py . build/bedrock` (needs Pillow and numpy, like `tools/`). Store text: `bedrock/CURSEFORGE.md`.

| Path | What it is |
|---|---|
| `bedrock/scripts/engine.js` | The handling, cruise control and fuel, ported from `PowerBoatEngine.java` and the specs in `PowerBoats.java` |
| `bedrock/scripts/main.js` | Driving the boats in the world: floating, input, placing, refuelling, breaking, sound, wake, gauge |
| `bedrock/build_packs.py` | Builds both packs from this project: models from `tools/boats.py`, textures, icons, recipes, names and the engine sound from `src/main/resources` |
| `bedrock/tests/` | 18 checks: top speeds and handling against the Java numbers, models box-for-box against `BoatModels.java`, and the script against a mock of the game |

Change a boat's numbers in both `PowerBoats.java` and the `SPECS` table in `engine.js`. Models, textures and recipes follow the Java project on their own.

## Requirements

Minecraft 26.3, Fabric Loader 0.20.1 or newer, [Fabric API](https://www.curseforge.com/minecraft/mc-mods/fabric-api), Java 25. Install it on both the client and the server.

## License

MIT. See `LICENSE`.

## Project layout

- `src/main/java/com/zacmods/powerboats/`: boats, engine/fuel logic and registration
  - `PowerBoats.java`: the speed, handling and tank numbers for each boat are in the `*_SPEC` lines at the top
  - `PowerBoatEngine.java`: thrust, drift, turning, fuel, sound, wake and fuel gauge
- `src/client/java/com/zacmods/powerboats/client/`: rendering (`BoatModels.java` is generated)
- `src/main/resources/`: textures, sounds, recipes, language file
- `tools/`: Python scripts that generate the boat models and textures
  (`python3 tools/gen.py && python3 tools/icons.py`; they need Pillow and numpy).
  Edit `tools/boats.py` to reshape or recolor a boat.

## Building locally (optional)

Install a Java 25 JDK, then run `./gradlew build` (or `gradlew.bat build` on Windows). The jar ends up in `build/libs/`.
