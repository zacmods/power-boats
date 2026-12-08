# Powerboats (Fabric, Minecraft 26.4)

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
   Unzip it: inside is `powerboats-1.0.2+26.4.jar`. That's the mod.

If the Actions tab is empty, the `.github` folder didn't upload. Use **Add file → Create new file**, name it
`.github/workflows/build.yml`, paste the contents of that file from this folder, and commit.

If the build fails (red X), open the run, click the failed **build** step, and copy the error lines.

## Requirements

Minecraft 26.4, Fabric Loader 0.20.1 or newer, [Fabric API](https://www.curseforge.com/minecraft/mc-mods/fabric-api), Java 25. Install it on both the client and the server.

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

## Minecraft versions

Each jar works with one Minecraft version (and that version's hotfixes, like 26.4.1). The jar name ends in the version it's for.

| Minecraft | Branch | Jar name ends in |
|---|---|---|
| 26.4 | `main` | `+26.4.jar` |
| 26.3 | `26.3` | `+26.3.jar` |

To build the 26.3 version, run the build on the `26.3` branch (Actions tab → pick the branch), or check it out and run `./gradlew build`.

When the next Minecraft version comes out, first copy `main` to a branch named after the current version (for example `26.4`), then update `main` to the new version. Players on older versions can keep using the older files on CurseForge/Modrinth.
