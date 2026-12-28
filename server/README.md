# MindsEvo Local Report Server

This is a local-only server used to collect raw game attempts and verify report data on the server side.

## Features

- Local SQLite persistence
- Server-side report recomputation
- Report submit endpoint: `POST /api/v1/reports/submit`
- Report query endpoint: `GET /api/v1/reports/:sessionId`
- History save endpoint: `POST /api/v1/history/save`
- History load endpoint: `GET /api/v1/history/load/:sessionId`
- History statistics endpoint: `GET /api/v1/history/statistics`
- History filter options endpoint: `GET /api/v1/history/catalog/options`
- History overview endpoint: `GET /api/v1/history/statistics/overview`
- History recommendation endpoint: `GET /api/v1/history/recommend`
- Radar record ingest endpoint: `POST /api/v1/radar/records`
- Radar matrix read endpoint: `GET /api/v1/radar/matrix`
- Fixed chess root-gene save endpoint: `POST /api/v1/chess/root-gene/save`
- Fixed chess root-gene finalization endpoint: `POST /api/v1/chess/root-gene/formalize`
- Root-gene service health endpoint: `GET /api/v1/chess/root-gene/health`
- Health endpoint: `GET /health`

## Run locally

1. Install dependencies:

   npm install

2. Start server:

   npm run dev

3. Default server URL:

   http://localhost:8787

The root-gene writer resolves `web/chess` relative to this server (`../../chess`
from `src/`). It writes academy-native manifests and `.anno.json`, `.solution.txt`,
and `.exp.txt` files under the matching course directory. The browser never
chooses a folder or sends an arbitrary filesystem path. Start this server before
using “存储到题库”.

## Go position editor

The “双眼与经典眼形” initial positions are also available in the play directory
and editor under “棋形基础”. Its bank is independent of the existing lesson:
editing a position, record or explanation does not change the teaching script.
Restart the local server after updating it to enable saving this bank.

The editor uses `/api/v1/go/bank/workspace?course=...` for all six mapped
lessons. Its separate `editor-<lesson-bank>.mjs` index is initialized from the
published bank on first save; edits do not change the published lesson. Existing
positions may be updated, or copied under an unused number in the same group.
Original lesson entries cannot be deleted in the workspace; added entries can.
The `editorGroup` and `editorNumber` fields identify an added position for later
manual course integration. Explanations and exercise judgments must be reviewed
and updated separately; editing a position does not publish them.

Each position and size is stored in an individual SGF file in `web/go/academy`.
The first workspace save can create many files for an inline bank, including
unchanged positions. Restart the local server after changes to the Go bank
validation or storage modules, then refresh the editor so it can load and save
the updated bank. Older servers return 404 for the workspace endpoint rather
than saving into a published bank.
One recorded line is supported per position and size. In “气与连接”, an
explanation can also be saved without a recorded line. Existing recorded-line
explanations remain readable. The lesson keeps answers and practice materials
hidden until requested, and can replay a recorded line. The play page loads the
same materials and can prepare the line for stepwise replay with undo/redo.
Each “气与连接” topic opens its own menu; modified and new workspace positions
appear there as pending previews alongside the published teaching content.
Go course quizzes narrate the question, choices and answer feedback when voice
is enabled.
Practice examples retain their assigned numbers when other examples are removed.
The existing operation exercises are L2; L3 is reserved for future exercises.
Demonstration steps, narration and highlights are configured in the lesson bank,
not through the editor.
The editor does not automatically alter `pendingTargets`, targets or solutions
when a position changes. These teaching fields must be reviewed separately
before the workspace position is integrated into the published lesson.
An optional `targets` map identifies the target black stone by absolute
zero-based row and column for each configured size, independently of the
position's storage anchor. Existing entries without it retain their original
anchor-based target.
“提子” uses a `solutions` map keyed by board size. Each configured entry holds
absolute zero-based `target` and `move` coordinates and the captured `count`.
The validator checks that the target is a white group with exactly that last
liberty and that the black move captures the stated number. Pending sizes remain
editable and cannot be used for demonstrations or answers until configured.
An open-ended L2 exercise may use `{ "mode": "play", "target": [row, col] }`
instead. The learner is prompted to use human-AI mode as Black; capturing the
target white group displays and announces completion. Any recorded line is a
possible variation rather than a fixed answer.
Its existing quizzes retain their independent original positions.
“清除棋盘” clears only the current size; an existing recorded line for that size
is removed after confirmation, while the explanation and other sizes are retained.
SGF files are immutable and content-addressed; saves publish files before
atomically replacing the versioned index. Old files are retained so existing
readers remain valid. Back up the index and its referenced SGF files together.
External SGF import, variations and playback within the editor are not yet supported.
Board-lesson exercise answers use named points or coordinates valid on all three board sizes;
recorded game lines do not replace exercise answers automatically.
The workspace Live Server settings exclude these generated bank files to prevent
an automatic reload from interrupting a save. Restart Live Server after changing
the settings; reload other open pages manually to pick up saved bank changes.

## Chinese chess engine API

The Chinese chess AI uses Pikafish, not the international-chess Stockfish
service. Set `MINDSEVO_PIKAFISH_PATH` to the Pikafish executable when it is not
available at the local development default path. `MINDSEVO_PIKAFISH_NNUE_PATH`
can override the adjacent `pikafish.nnue` file.

- `GET /api/v1/chinese-chess/engine/health` reports engine and NNUE availability.
- `POST /api/v1/chinese-chess/engine/ai-ai/config` accepts independent `red` and
  `black` settings (`threads`, `hash`, `depth`, `movetime`, `multiPv`,
  `moveOverhead`).
- `POST /api/v1/chinese-chess/engine/ai-ai/move` accepts `{ fen, side, settings }`
  and returns Pikafish's best move, parsed analysis, and board coordinates. UCI
  move ranks are converted to the web board's zero-based row indices.

The AI-AI page requires this local server on port 8787. The engine is serialized
between sides through one Pikafish process; it applies each side's configuration
before searching. The browser's shared Xiangqi engine settings are stored under
`mindsevo.chinese-chess.engine-settings.v1`; the AI engine settings page edits
the system maximum, while human-vs-AI and each AI-vs-AI side may select a lower
depth/time profile. Academy, endgame, and root-gene searches always use the
shared maximum. The recommended ceiling is 4 threads, 512 MB Hash, depth 30,
5 seconds, and one principal variation; actual searches may finish earlier
when the depth limit is reached. Existing saved settings are not overwritten;
use the settings page's restore-defaults button to adopt the recommendation.

Pikafish NNUE is loaded from its configured file. No Xiangqi endgame tablebase
is currently integrated; do not confuse this with the Syzygy tablebase probe
used by the separate international-chess pages.

Human-AI play also requires this service. The static website on port 5500 does
not start the engine API. In VS Code, run the workspace task
`Start MindsEvo local engine server` (Tasks: Run Task). The task also runs on
folder open when automatic tasks are allowed for this workspace. Leave its
terminal running while playing; after starting it, click Play to retry a failed
engine connection. Do not start a second copy if port 8787 is already in use.

Switching back to Human-AI through the shared control panel preserves the
position and human side, and resumes play automatically after the engine health
check succeeds. If it is the AI's turn, it moves before the human can play.

## Chinese chess desktop puzzle bank

Import all desktop collections without modifying the desktop originals:

```powershell
node web\tools\build-chinese-chess-bank.mjs 'C:\Users\xiaod\chinese_chess'
node web\tools\test-chinese-chess-bank.mjs 'C:\Users\xiaod\chinese_chess'
```

Run these commands from the workspace root. The importer copies the desktop
`question_bank\data` collections and their FEN, metadata, PGN, solution and
explanation files into `web\chinese-chess\bank`, and builds its root manifest.
All three play modes use this manifest through the shared puzzle-bank module,
grouped by collection, level and category. Existing L1 endgame manifests and
web-authored puzzles are retained. Source folders determine levels; metadata
names supply the displayed titles. A legacy metadata trailing comma is reported
and normalized for indexing only; original files are preserved.
Passing the desktop path to the validator also checks that every source file was
copied byte-for-byte and every source FEN is indexed.

The Chinese chess root-gene editor provides a red/black standard-piece palette,
an interactive puzzle directory, and endgame, attacking and tactics selectors
at L1–L3. The header's usage dialog explains the existing Chinese puzzle IDs,
the separate current manual-ID format, editable source puzzles and local-service needs.
The directory also includes opening positions, which cannot be created as manual
opening entries in this editor.
Saving a loaded imported puzzle updates that source entry after confirmation;
only manual entries can be deleted. IDs use `eg_CUSTOM_L1-001`, `at_CUSTOM_L2-001` or
`tac_CUSTOM_L3-001` (all three prefixes support all three levels).
Click a board piece and then a destination to reposition it without move-rule
restrictions; clicking the selected square cancels selection. Palette placement
and erasing cancel board selection. Kings can be repositioned but not overwritten
or erased. Reset restores the last loaded board and side to move (the standard
starting position before any puzzle is loaded), without changing saved files.
The editor's manual, human-AI and AI-AI controls switch in place without opening
play pages or adding analysis panels. Manual mode edits freely; human-AI uses
legal moves and the selected human side. AI-AI starts paused until Play is
clicked. Switching modes retains the current position and play history; editing
the position begins a new history. Reset, loading, switching, undo and page exit
cancel pending engine work; errors leave the current board available for retry.
Automatic voice starts disabled in this editor; sound effects remain enabled,
and the voice button can explicitly enable move announcements.
The desktop editor uses four compact columns: editing controls, board, solution
and explanation editor, and the original searchable puzzle directory on the far
right. The FEN preview below the board is removed; operation/error messages
remain visible in the footer. The material panel
loads, records and edits solutions and explanations. The Answer and Explanation
buttons open a list of the current puzzle's saved material links; selecting a
link loads only that material without opening a local file picker or changing
the board. Empty lists explicitly indicate missing materials. Loaded or edited
notation can be replayed using Play in manual mode,
with pause, previous/next steps, restart and speed control. Playback uses a
read-only move list (one round per line, red and black in separate columns)
to highlight and scroll to the current move; clicking a move
jumps to that step. Exiting playback restores the unchanged notation editor.
Playback uses the
notation parser rather than the AI engine. Returning to editing restores the
pre-playback board and move history; loading or saving alone never starts playback.
A manually arranged position can be recorded or annotated before it is saved. Start recording and
use legal manual moves, human-AI, or AI-AI
(Play starts the engine). Horse/elephant notation uses destination files;
recordings use one round per line with a space between red and black moves,
and are round-trip checked through the same parser as lesson playback.
Saving an existing solution also normalizes it to this round format while
retaining comments; a successful save updates the editor without changing the board.
Unresolvable notation is reported rather than saved as an incorrect solution.
Material saves use the existing versioned API. If the starting position is not
yet saved, they first save it using the entered name and classifications, then
save the material. The recording's starting FEN, not the current played position,
is persisted; the board and move history remain unchanged. Saving prompts for a filename,
defaulting to the loaded file; the same filename overwrites it, while a different
name/number creates another entry. Both source and manual puzzle materials are
editable. Saving a loaded source puzzle also permits changing its position,
name, level and classifications in place, with confirmation. Renaming or changing
type/level allocates a new ID and retains the old ID for traceability rather
than leaving a duplicate catalog entry. Source FEN and metadata are updated,
and existing solution/explanation links and files are preserved; changing the
position warns that those materials need review. The board and editor contents
are not reloaded. Stale source titles/positions are rejected and failed writes
roll back previously written source files. API errors retain
editor content for retry. Saving a manual puzzle also preserves the existing
game object, selection, undo history and redo stack.

When serving this editor with VS Code Live Server, exclude
`**/chinese-chess/bank/**` in `liveServer.settings.ignoreFiles`. Otherwise API
writes to FENs, materials or classification manifests trigger a full browser
reload and reset the in-progress board, even though the editor does not redraw
it. Workspace settings are provided for opening either `mindsevo` or `web`;
restart Live Server after changing these settings. Source-code live reload
remains enabled. Ordinary directory/classification updates use explicit fetches
and do not need a browser reload.

The double-human play page now displays read-only
solutions and paired explanations (including audio and solution playback);
its editing/recording/saving controls are removed. Human-AI and AI-AI play
pages show only the board, shared controls, AI analysis and engine settings;
puzzle libraries, practice boxes and material editors are removed. Switching
back to manual play still transfers the current position and its source materials.
For compatibility, manual files remain in `bank/endgame/L1/custom` and its
manifest. The shared bank loader merges these entries into the appropriate
family/level for the editor and all three play modes. Restart the local API
after updating the writer to enable the expanded ID format.

The shared Xiangqi game core detects three occurrences of the same move within
two identical complete position cycles, counting the entering move only when
its preceding position also matches. A unilateral perpetual checker loses
when their third repeated checking move is made. For the supported direct
chases of a rook or inadequately protected piece, and for allowed repetitions,
the core allows two more rounds for a deviation before adjudicating. It also
detects bare generals and 60 consecutive full moves without captures (with no
more than ten checking moves per side). The manual two-player page also offers
draw by agreement. This is an automatic-play adaptation of the
[Chinese Xiangqi Association-approved 2020 rules](https://cnchess.net/rules/rules2020.html),
including the [draw conditions](https://cnchess.net/rules/ChapterOneSection4.html),
[repetition adjudication](https://cnchess.net/rules/ChapterFiveSection23.html),
and [cycle definitions](https://cnchess.net/rules/ChapterSixSection24.html).
It does not emulate tournament referee claims or cover every expert judgment
case in long-kill, compound chase, exchange and material-valuation examples.
It does not enforce the competition-specific 25-round draw restriction or
referee claims; the two-round waiting period and the chase classifier are
simplifications, and a deviation ends the current automatic pending cycle.
Those complex positions should be referred to a human arbiter rather than
treated as a complete automatic implementation of the official examples.

Root-gene, endgame, human-AI and AI-AI engine requests include the available
starting FEN and move history. The service validates and replays that history
against the current FEN before sending it to Pikafish; FEN-only diagnostics
remain supported but cannot assess earlier repetitions. If the returned move
would cause the moving side a recognized perpetual-check or already-pending
chase loss immediately or after an opponent reply, the service searches again
among safe legal moves.
If none exist it retains the move and returns a warning. This guard does not
adjudicate all types of long chase or guarantee a winning alternative. Reloading
a standalone FEN does not restore history that was not saved with it.
Restart the local API after changing the engine service.

```powershell
node web\tools\test-chinese-root-gene-service.mjs
node web\tools\test-chinese-puzzle-bank.mjs
node web\tools\test-chinese-recorded-notation.mjs
node web\tools\test-chinese-root-gene-draft.mjs
```

The Chinese chess academy endgame basics page restores the desktop layout.
Observation > rook lists all eleven single-rook positions from `endgame/L1/rook`,
grouped by title. Lone-rook mate retains `eg_R-K_L1-001` through `005`; the other
groups cover one/two advisors, one/two elephants, advisor plus elephant, and full
advisors/elephants. Horse-rook and cannon-rook placeholders are removed from
observation only; the double-rook placeholder is removed from all endgame menus.
Observation > horse replaces its old placeholders with all five L1 single-horse
positions (bare general, one/two advisors and one/two elephants), using the same
title submenus, solution playback and in-page mode switching as rook lessons.
Observation > cannon replaces the old menu with six L1 single-cannon positions,
including cannon with advisor/elephant. Practice > cannon contains the two
multi-cannon positions stored under the L1 cannon directory (their IDs retain
the desktop L2/L3 tags). Their source solutions are placeholders and explanations
are absent, so they open in manual practice with explicit missing-material notices
instead of attempting to play the placeholder examples.
Observation > pawn replaces its placeholders with all three L1 pawn positions:
single pawn versus advisor, single pawn versus bare general, and three pawns
versus full advisors/elephants. These use the same solution and mode controls.
The three-pawn source solution has an ambiguous `兵四平三` (two pawns on that
file). Its board and materials load, but notation playback reports the ambiguity
and remains disabled; local manual/engine modes remain available. Source notation
is preserved rather than choosing a pawn arbitrarily.

## Chinese chess basic tactics

`chinese-chess/academy/tactics/index.html` reuses the endgame lesson controller,
standard board, material panels and in-page modes. All three sections use the same
7 group buttons and 28 tactic submenus. Only observation connects the 55 indexed
positions from the original 17 categories. Related old categories are explicitly
labelled as reference positions, not as verified examples of the narrower new
tactics; unmatched tactics show unconnected placeholders.
Practice and question practice show unconnected placeholders; their separate
exercise/question datasets will be connected later.
The existing solution files for these positions contain only desktop placeholders:
the page explicitly disables reference playback until real notation is provided.
Manual/Human-AI/AI-AI practice remains available, with AI-AI paused until play.
The learning center and legacy tactics module URL open this page.

```powershell
node web\tools\test-chinese-tactics.mjs
```

## Chinese chess basic attacking

`chinese-chess/academy/attacking/index.html` uses the same standard board, controls,
material panels and lesson controller as basic tactics. Observation, practice and
question practice share five teaching groups and 25 method submenus. The groups
are a child-oriented learning sequence, not a universal technical classification.
Observation menus include each unit's guiding question and each method's core knowledge.
`attacking-catalog.mjs` keeps each method's independent RootGene ID separate from
its teaching group and the original puzzle ID.

Only observation connects puzzles. Title matching across all attacking levels
connects classified methods to their positions; combined-method positions may
appear under more than one method. Original titles and files are preserved,
including the source spellings `空头跑`, `高掉马` and `重跑` matched by explicit aliases.
`大刀剜心` is the canonical name for the formerly labeled `大胆穿心` custom puzzle;
the existing `大刀剜心` L2 positions are classified under the same method. The
connected positions provide 12 legally validated solution variants; placeholder
solution files cannot be played. Missing explanations are explicitly indicated.

Practice and question practice remain placeholders. The proposed four training
levels (recognition, finding the method, completing mate and variation application)
and 2–4 curated positions per method are future content work, not implemented
exercise or scoring features. The learning center, intro and legacy
`module.html?module=attack` entry points open this page.

```powershell
node web\tools\test-chinese-attacking.mjs
```

## Chinese chess basic opening

`chinese-chess/academy/opening/index.html` reuses the standard lesson board,
controls and material panels. The knowledge base groups demonstrations by opening
system, while opening thinking and questions follow six thinking themes. Opening
examples and commentary are intended to illustrate ideas rather than prescribe
fixed sequences. The learning center, intro and legacy
`module.html?module=opening` entry points open this page.

```powershell
node web\tools\test-chinese-opening.mjs
```

Each puzzle includes FEN, numbered solution variants and matching explanations. The shared
control panel supports reset, stepping, automatic playback and spoken moves;
notation highlights follow playback. All four lesson pages show one numbered round
per compact row, with red and black moves in separate clickable columns and no
blank rows. Black-to-move positions leave the first red column empty. The desktop
board, course and material columns sit 10px apart without an oversized board column;
on phones the material panels stack to preserve room for both moves.
Reference stepping/playback and live manual/engine moves also share capture,
check and result feedback. The sound toggle controls effects only; the separate
automatic-voice toggle controls move/capture/check/result narration. Both are on
initially and independent. Capture destinations are amber,
checked kings red, losing kings dark red and winning kings green. Results are
derived from the core rules (including stalemate as a loss), never from merely
reaching the end of a solution. Undo updates highlights without announcing a new
move; reset, source changes and page exit cancel obsolete speech.

All three play modes, the four lesson pages and classic demonstrations use
`shared/board-audio.mjs`. Each explanation area has its own Play/Stop commentary
button. It reads only the displayed/edited explanation, stripping source markers;
it never reads analysis/status in place of commentary. Empty/missing commentary
disables the button. Explicit commentary works even with automatic voice/effects
off, uses the shared volume, and pauses autoplay/engine work. Starting playback or
making a move stops commentary; changing source, reset or navigation stops stale
speech. Muting automatic voice does not cancel explicit commentary. Zero volume
stops speech and unsupported/failed audio is reported visibly.

```powershell
node web\tools\test-chinese-lesson-feedback.mjs
node web\tools\test-chinese-board-audio.mjs
```

Moves are resolved from notation using the
core legal-move rules rather than hardcoded coordinates. Numbered solutions take
precedence over legacy base files, some of which contain only placeholder text.
Other observation/practice categories and quizzes remain unconnected.

On this lesson page, the three mode controls switch locally instead of navigating
to play pages. They retain the current board, side to move, original solution and
explanation. Human-AI uses the selected side for the human; selecting AI-AI leaves
it paused until the play control is clicked, then continues from the current turn.
Mode changes cancel stale engine requests. Live undo/redo act on
practice moves; clicking an original solution move returns to notation playback.
Engine failures retain the position and expose a retry through the play control.
Other pages retain the shared panel's existing mode navigation.

```powershell
node web\tools\test-chinese-endgame-playback.mjs
```

## Example payload

```json
{
  "sessionId": "sess-001",
  "gameKey": "number-pattern-hunter",
  "geneIds": ["RG.PATTERN.SEQUENCE.BASIC"],
  "locale": "zh",
  "startedAt": "2026-07-04T10:00:00.000Z",
  "finishedAt": "2026-07-04T10:03:00.000Z",
  "attempts": [
    {
      "questionIndex": 0,
      "questionId": "Q1",
      "selectedOption": "A",
      "isCorrect": true,
      "usedHint": false,
      "responseMs": 4200
    },
    {
      "questionIndex": 1,
      "questionId": "Q2",
      "selectedOption": "C",
      "isCorrect": false,
      "usedHint": true,
      "responseMs": 6900
    }
  ]
}
```

## History API quick usage

1. Save history (same payload as submit):

  `POST /api/v1/history/save`

2. Load one history session:

  `GET /api/v1/history/load/:sessionId`

3. Aggregate statistics:

  `GET /api/v1/history/statistics?gameKey=number-pattern-hunter&geneId=RG.PATTERN.SEQUENCE.BASIC&limit=200`

4. Aggregate overview by game:

  `GET /api/v1/history/statistics/overview?limit=1000`

  Optional filters:

  `GET /api/v1/history/statistics/overview?limit=1000&gameKey=number-pattern-hunter&geneId=RG.PATTERN.SEQUENCE.BASIC`

5. Get recommendations:

  `GET /api/v1/history/recommend?topN=3`

Recommendation output now includes metadata-mapped `targets` for each weak RootGene:

- `targets.games[]`
- `targets.lessons[]`
- `targets.videos[]`

Recommendation output also includes adaptive policy fields:

- `policy.band` (`foundation_rebuild`, `stabilize_and_transition`, `advance_and_challenge`)
- `policy.targetDifficulty` (expected learning level)
- `policy.resolvedDifficulty` (best available level in metadata)

Overview output now includes daily trend:

- `dailyTrend[]` with `day`, `sessions`, `avgAccuracy`, `avgScore`

History Lab page:

- `history/index.html`
- Supports server URL, `gameKey`, and `geneId` filter inputs
- Autocomplete options come from `GET /api/v1/history/catalog/options`

## Radar API quick usage

Records are stored verbatim (no field renaming), keyed by `(profileId, key)` for
idempotent re-posting. `key` is the same history key the client already computes
in `report()` (`{gameId}:history:{ts}` with a `-N` suffix on collision).

1. Post a batch of records:

  `POST /api/v1/radar/records`

  ```json
  {
    "records": [
      {
        "key": "find-it:history:1700000000000",
        "record": {
          "profileId": "p1",
          "gameId": "find-it",
          "ts": 1700000000000,
          "gradeCode": "K1",
          "geneIds": ["RG.ATTENTION.SEARCH.VISUAL"],
          "score": 8,
          "total": 10
        }
      }
    ]
  }
  ```

  Response: `{ "ok": true, "accepted": ["find-it:history:1700000000000"], "rejected": [] }`

2. Read the aggregated (gene × grade) matrix for a profile:

  `GET /api/v1/radar/matrix?profileId=p1`

  Response is the verbatim output of `radar-reader.js`'s `RadarReader.read()`
  (the server does not reimplement aggregation), wrapped in `{ "ok": true, ... }`.
