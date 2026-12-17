# devlevel

Tools for the developer-level data (plan section 4 in `../../docs/PLAN.md`) kept in `bench/data/developer-level/`.
Python 3 standard library only; run from the repository root.

| File | Purpose |
|---|---|
| `validate.py` | Validates every `<tool>.<platform>.json` against `../report/developer-level.schema.json` |
| `render.py` | Writes `bench/docs/data/D4-tables-ios.md`, `D4-tables-android.md` and `D4-summary.md` from the JSON files |
| `backends.py` | Collects the backends seen in result files into `_snapshot/backends-observed.json` |
| `maintenance.py` | Fetches the maintenance figures (releases, issues) of a snapshot date |
| `count_rne_registry.py <models.ts>` | Counts the models in the react-native-executorch model registry |
| `buildprobe/` | Clean build time and app size with and without each package; see its README |

The protocol and the log of the snapshot are in `bench/docs/data/D4-protocol.md` and `D4-log.md`.
