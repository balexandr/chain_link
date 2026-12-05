#!/usr/bin/env node
// Chain Link puzzle generator, from the 2026-09-03 difficulty bump.
// See GAME_DESIGN.md for why (4x4/length-7 was solvable in seconds).
//
// Grid: 5x5. Chain length: 9-10 words. Puzzles are built by random-
// walking a curated graph of real English compound words/phrases,
// then threading that word chain onto a self-avoiding path on the
// grid. Remaining cells are filled with other graph words (unused
// this puzzle) as visual noise. The game only ever checks the
// explicit `connections` list on submit (see useGameState.js), never
// a live dictionary, so filler words can never accidentally create a
// false-valid move.
//
// Usage: node scripts/generate-puzzles.mjs [--from=YYYY-MM-DD] [--to=YYYY-MM-DD]
//   [--dry-run] [--cooldown=N] [--respect-future] [--salt=X] [--progress] [--force]
// Defaults: --from is the day after the last existing puzzle, --to is 90
// days later. Dates on or before today (ET) need --force (see range.mjs).

import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import { resolveRange, todayEt } from './range.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUZZLES_PATH = path.join(__dirname, '..', 'src', 'data', 'puzzles.json');

const GRID_SIZE = 5;
const MIN_CHAIN = 9;
const MAX_CHAIN = 10;

// ── Compound-word graph ─────────────────────────────────────────────
// Each entry [A, B] means A+B (or the phrase "A B") is a real,
// verifiable English compound word/phrase. Direction is load-bearing:
// the chain can only step A -> B along a listed edge, never B -> A,
// so the words the player walks always read as a real compound in
// that order.
const EDGES = [
  // FIRE / PLACE / MAT / DOOR / BELL / BOY / SCOUT (original family)
  ['FIRE', 'PLACE'], ['FIRE', 'FLY'], ['FIRE', 'WORK'], ['FIRE', 'ARM'],
  ['FIRE', 'HOUSE'], ['FIRE', 'WOOD'], ['FIRE', 'BALL'], ['FIRE', 'TRUCK'],
  ['FIRE', 'SIDE'], ['FIRE', 'MAN'],
  ['PLACE', 'MAT'], ['PLACE', 'HOLDER'], ['MARKET', 'PLACE'], ['WORK', 'PLACE'],
  ['DOOR', 'MAT'], ['DOOR', 'BELL'], ['DOOR', 'WAY'], ['DOOR', 'STEP'],
  ['DOOR', 'KNOB'], ['BACK', 'DOOR'], ['TRAP', 'DOOR'], ['DOOR', 'MAN'],
  ['OUT', 'DOOR'], ['IN', 'DOOR'],
  ['DOOR', 'BELL'], ['BELL', 'BOY'], ['BLUE', 'BELL'], ['BAR', 'BELL'],
  ['DUMB', 'BELL'], ['BELL', 'HOP'], ['BELL', 'TOWER'],
  ['BOY', 'FRIEND'], ['BOY', 'SCOUT'], ['COW', 'BOY'], ['PLAY', 'BOY'],
  ['SCHOOL', 'BOY'], ['BOY', 'HOOD'],
  ['SCOUT', 'MASTER'], ['EAGLE', 'SCOUT'], ['TALENT', 'SCOUT'],

  // WORK / LIGHT / LAMP
  ['WORK', 'OUT'], ['WORK', 'SHOP'], ['HOME', 'WORK'], ['NET', 'WORK'],
  ['FRAME', 'WORK'], ['WORK', 'FORCE'], ['WORK', 'BOOK'], ['WORK', 'BENCH'],
  ['ART', 'WORK'], ['TEAM', 'WORK'], ['WORK', 'LOAD'], ['WORK', 'ROOM'],
  ['GROUND', 'WORK'], ['WORK', 'MAN'],
  ['LAMP', 'LIGHT'], ['DAY', 'LIGHT'], ['MOON', 'LIGHT'], ['SUN', 'LIGHT'],
  ['FLASH', 'LIGHT'], ['LIGHT', 'HOUSE'], ['LIGHT', 'BULB'], ['SPOT', 'LIGHT'],
  ['HEAD', 'LIGHT'], ['STOP', 'LIGHT'], ['LIGHT', 'WEIGHT'],
  ['LIME', 'LIGHT'],
  ['LAMP', 'SHADE'], ['LAMP', 'POST'],

  // WELL / SHELF / BOOK / TOWER
  ['FARE', 'WELL'], ['STAIR', 'WELL'], ['INK', 'WELL'],
  ['BOOK', 'SHELF'], ['SHELF', 'LIFE'],
  ['BOOK', 'WORM'], ['BOOK', 'CASE'], ['BOOK', 'MARK'], ['NOTE', 'BOOK'],
  ['TEXT', 'BOOK'], ['COOK', 'BOOK'], ['HAND', 'BOOK'], ['BOOK', 'STORE'],
  ['WATCH', 'TOWER'], ['BELL', 'TOWER'],

  // BACK / PACK / PASS / WORD
  ['BACK', 'PACK'], ['BACK', 'GROUND'], ['BACK', 'YARD'], ['BACK', 'BONE'],
  ['BACK', 'FIRE'], ['BACK', 'STAGE'], ['BACK', 'STOP'], ['BACK', 'BOARD'],
  ['BACK', 'LASH'], ['HORSE', 'BACK'], ['COME', 'BACK'], ['SET', 'BACK'],
  ['FEED', 'BACK'], ['PIGGY', 'BACK'], ['OUT', 'BACK'], ['DRAW', 'BACK'],
  ['THROW', 'BACK'],
  ['ICE', 'PACK'], ['WOLF', 'PACK'],
  ['PASS', 'WORD'], ['PASS', 'PORT'], ['PASS', 'OVER'], ['BY', 'PASS'],
  ['KEY', 'WORD'], ['CROSS', 'WORD'], ['WATCH', 'WORD'], ['BUZZ', 'WORD'],

  // PLAY / GROUND / HOUSE / BOAT
  ['PLAY', 'GROUND'], ['PLAY', 'HOUSE'], ['PLAY', 'BOY'], ['PLAY', 'MATE'],
  ['PLAY', 'WRIGHT'], ['PLAY', 'BACK'], ['PLAY', 'PEN'], ['PLAY', 'OFF'],
  ['PLAY', 'ROOM'], ['SCREEN', 'PLAY'],
  ['UNDER', 'GROUND'], ['FAIR', 'GROUND'], ['BATTLE', 'GROUND'], ['CAMP', 'GROUND'],
  ['PLAY', 'HOUSE'], ['FIRE', 'HOUSE'], ['LIGHT', 'HOUSE'], ['GREEN', 'HOUSE'],
  ['DOG', 'HOUSE'], ['TREE', 'HOUSE'], ['WARE', 'HOUSE'], ['HOUSE', 'BOAT'],
  ['HOUSE', 'WORK'], ['HOUSE', 'HOLD'], ['PENT', 'HOUSE'], ['COURT', 'HOUSE'],
  ['FARM', 'HOUSE'], ['HOUSE', 'WIFE'], ['POWER', 'HOUSE'],
  ['SAIL', 'BOAT'], ['ROW', 'BOAT'], ['BOAT', 'HOUSE'], ['TUG', 'BOAT'],
  ['SPEED', 'BOAT'],

  // YARD / STICK / MATCH / BOX / MAIL / MAN
  ['JUNK', 'YARD'], ['COURT', 'YARD'], ['SHIP', 'YARD'], ['VINE', 'YARD'],
  ['GRAVE', 'YARD'], ['YARD', 'STICK'],
  ['LIP', 'STICK'], ['CHOP', 'STICK'], ['DIP', 'STICK'], ['BROOM', 'STICK'],
  ['MATCH', 'STICK'], ['DRUM', 'STICK'], ['SLAP', 'STICK'],
  ['MATCH', 'BOX'], ['MATCH', 'MAKER'], ['MATCH', 'POINT'],
  ['MAIL', 'BOX'], ['SAND', 'BOX'], ['TOOL', 'BOX'], ['ICE', 'BOX'],
  ['BOX', 'CAR'], ['BOX', 'OFFICE'], ['IN', 'BOX'], ['JUKE', 'BOX'],
  ['LUNCH', 'BOX'],
  ['MAIL', 'MAN'], ['VOICE', 'MAIL'], ['BLACK', 'MAIL'], ['AIR', 'MAIL'],
  ['MAIL', 'ROOM'],
  ['DOOR', 'MAN'], ['POST', 'MAN'], ['POLICE', 'MAN'], ['FIRE', 'MAN'],
  ['SNOW', 'MAN'], ['WORK', 'MAN'], ['FRESH', 'MAN'], ['MAN', 'HOLE'],
  ['MAN', 'KIND'], ['MAN', 'POWER'], ['CHAIR', 'MAN'], ['WATCH', 'MAN'],
  ['WEATHER', 'MAN'], ['HORSE', 'MAN'],

  // POWER / HORSE / SHOE / SNOW / BALL
  ['HORSE', 'POWER'], ['POWER', 'HOUSE'], ['SUPER', 'POWER'], ['WILL', 'POWER'],
  ['HORSE', 'BACK'], ['HORSE', 'SHOE'], ['HORSE', 'PLAY'], ['RACE', 'HORSE'],
  ['SEA', 'HORSE'],
  ['SHOE', 'LACE'], ['SHOE', 'BOX'], ['SNOW', 'SHOE'], ['GUM', 'SHOE'],
  ['SNOW', 'MAN'], ['SNOW', 'SHOE'], ['SNOW', 'BALL'], ['SNOW', 'FLAKE'],
  ['SNOW', 'STORM'], ['SNOW', 'PLOW'], ['SNOW', 'FALL'], ['SNOW', 'BOARD'],
  ['BASE', 'BALL'], ['FOOT', 'BALL'], ['BASKET', 'BALL'], ['EYE', 'BALL'],
  ['FIRE', 'BALL'], ['MEAT', 'BALL'], ['HAIR', 'BALL'], ['BALL', 'PARK'],
  ['BALL', 'ROOM'], ['BALL', 'POINT'], ['HAND', 'BALL'], ['PIN', 'BALL'],

  // PARK / WAY / GATE / STEP / LADDER
  ['BALL', 'PARK'], ['PARK', 'WAY'], ['PARK', 'LAND'],
  ['PARK', 'WAY'], ['DOOR', 'WAY'], ['HIGH', 'WAY'], ['RUN', 'WAY'],
  ['HALL', 'WAY'], ['DRIVE', 'WAY'], ['GATE', 'WAY'], ['SUB', 'WAY'],
  ['RAIL', 'WAY'], ['FREE', 'WAY'], ['WAY', 'SIDE'],
  ['GATE', 'WAY'], ['GATE', 'HOUSE'], ['GATE', 'POST'], ['FLOOD', 'GATE'],
  ['TAIL', 'GATE'],
  ['DOOR', 'STEP'], ['STEP', 'LADDER'], ['FOOT', 'STEP'], ['STEP', 'STOOL'],
  ['STEP', 'CHILD'], ['SIDE', 'STEP'], ['OVER', 'STEP'],

  // FOOT / PRINT / FINGER / NAIL / TIP / TOE / HOLD
  ['FOOT', 'STEP'], ['FOOT', 'BALL'], ['FOOT', 'PRINT'], ['FOOT', 'PATH'],
  ['FOOT', 'NOTE'], ['FOOT', 'HILL'], ['BARE', 'FOOT'], ['FOOT', 'LOOSE'],
  ['FOOT', 'HOLD'], ['FOOT', 'REST'], ['FOOT', 'WORK'], ['FOOT', 'BRIDGE'],
  ['FOOT', 'LOCKER'],
  ['FOOT', 'PRINT'], ['FINGER', 'PRINT'], ['BLUE', 'PRINT'], ['NEWS', 'PRINT'],
  ['PRINT', 'OUT'],
  ['FINGER', 'PRINT'], ['FINGER', 'NAIL'], ['FINGER', 'TIP'], ['FORE', 'FINGER'],
  ['FINGER', 'NAIL'], ['TOE', 'NAIL'], ['HANG', 'NAIL'],
  ['FINGER', 'TIP'], ['TIP', 'TOE'], ['TIP', 'OFF'],
  ['TIP', 'TOE'], ['TOE', 'NAIL'], ['TOE', 'HOLD'],
  ['TOE', 'HOLD'], ['FOOT', 'HOLD'], ['HOUSE', 'HOLD'], ['THRESH', 'HOLD'],
  ['HOLD', 'UP'], ['STRANGLE', 'HOLD'], ['STRONG', 'HOLD'], ['HOLD', 'OUT'],

  // HILL / SIDE / WALK / BOARD / KEY / HOLE
  ['FOOT', 'HILL'], ['ANT', 'HILL'], ['UP', 'HILL'], ['DOWN', 'HILL'],
  ['HILL', 'SIDE'], ['HILL', 'TOP'],
  ['HILL', 'SIDE'], ['FIRE', 'SIDE'], ['WAY', 'SIDE'], ['BED', 'SIDE'],
  ['POOL', 'SIDE'], ['ROAD', 'SIDE'], ['IN', 'SIDE'], ['OUT', 'SIDE'],
  ['SIDE', 'WALK'], ['SIDE', 'SHOW'], ['SIDE', 'KICK'], ['SIDE', 'BAR'],
  ['COUNTRY', 'SIDE'], ['RIVER', 'SIDE'], ['CURB', 'SIDE'],
  ['SIDE', 'WALK'], ['BOARD', 'WALK'], ['CAT', 'WALK'], ['JAY', 'WALK'],
  ['CROSS', 'WALK'], ['WALK', 'WAY'], ['WALK', 'OUT'], ['SLEEP', 'WALK'],
  ['BOARD', 'WALK'], ['SURF', 'BOARD'], ['KEY', 'BOARD'], ['CARD', 'BOARD'],
  ['SKATE', 'BOARD'], ['DASH', 'BOARD'], ['CHALK', 'BOARD'], ['SNOW', 'BOARD'],
  ['BLACK', 'BOARD'], ['BILL', 'BOARD'], ['CUP', 'BOARD'], ['CLIP', 'BOARD'],
  ['SCORE', 'BOARD'], ['BACK', 'BOARD'],
  ['KEY', 'BOARD'], ['KEY', 'WORD'], ['KEY', 'HOLE'], ['KEY', 'STONE'],
  ['KEY', 'CHAIN'],
  ['KEY', 'HOLE'], ['MAN', 'HOLE'], ['POT', 'HOLE'], ['LOOP', 'HOLE'],
  ['PIGEON', 'HOLE'], ['ARM', 'HOLE'], ['PEEP', 'HOLE'],

  // POT / FLOWER / BED / ROOM / MATE / TEAM / CLASS / CHECK / POINT / LIST
  ['POT', 'HOLE'], ['JACK', 'POT'], ['TEA', 'POT'], ['CROCK', 'POT'],
  ['FLOWER', 'POT'], ['POT', 'LUCK'],
  ['FLOWER', 'POT'], ['SUN', 'FLOWER'], ['WILD', 'FLOWER'], ['MAY', 'FLOWER'],
  ['FLOWER', 'BED'],
  ['FLOWER', 'BED'], ['BED', 'ROOM'], ['BED', 'SIDE'], ['BED', 'TIME'],
  ['BED', 'ROCK'], ['BED', 'SPREAD'], ['BUNK', 'BED'], ['FLAT', 'BED'],
  ['SEA', 'BED'], ['RIVER', 'BED'],
  ['BED', 'ROOM'], ['CLASS', 'ROOM'], ['BATH', 'ROOM'], ['REST', 'ROOM'],
  ['MAIL', 'ROOM'], ['PLAY', 'ROOM'], ['BALL', 'ROOM'], ['COURT', 'ROOM'],
  ['ROOM', 'MATE'],
  ['ROOM', 'MATE'], ['PLAY', 'MATE'], ['CLASS', 'MATE'], ['TEAM', 'MATE'],
  ['CHECK', 'MATE'], ['SOUL', 'MATE'], ['SHIP', 'MATE'],
  ['TEAM', 'MATE'], ['TEAM', 'WORK'],
  ['CLASS', 'MATE'], ['CLASS', 'ROOM'],
  ['CHECK', 'MATE'], ['CHECK', 'POINT'], ['CHECK', 'OUT'], ['CHECK', 'LIST'],
  ['RAIN', 'CHECK'], ['CHECK', 'BOOK'],
  ['CHECK', 'POINT'], ['VIEW', 'POINT'], ['PIN', 'POINT'], ['STAND', 'POINT'],
  ['GUN', 'POINT'], ['MATCH', 'POINT'], ['BALL', 'POINT'],
  ['CHECK', 'LIST'], ['PLAY', 'LIST'], ['BLACK', 'LIST'],

  // STORM / FALL / FLAKE / PLOW (snow family extras) / STONE / CHAIN
  ['SNOW', 'STORM'], ['STORM', 'PROOF'],
  ['SNOW', 'FALL'], ['RAIN', 'FALL'], ['WATER', 'FALL'], ['FALL', 'OUT'],
  ['SNOW', 'FLAKE'], ['CORN', 'FLAKE'],
  ['KEY', 'STONE'], ['MILE', 'STONE'], ['LIME', 'STONE'], ['STONE', 'WALL'],
  ['KEY', 'CHAIN'], ['CHAIN', 'SAW'], ['CHAIN', 'LINK'],

  // Extra branch words to add width/decoy potential to the graph
  ['SUN', 'RISE'], ['SUN', 'SET'], ['SUN', 'FLOWER'], ['SUN', 'LIGHT'],
  ['SUN', 'BURN'], ['SUN', 'SHINE'], ['SUN', 'ROOM'],
  ['RAIN', 'BOW'], ['RAIN', 'COAT'], ['RAIN', 'DROP'], ['RAIN', 'STORM'],
  ['RAIN', 'FOREST'],
  ['WIND', 'MILL'], ['WIND', 'SHIELD'], ['WIND', 'PIPE'], ['WIND', 'STORM'],
  ['WATER', 'FALL'], ['WATER', 'MARK'], ['WATER', 'MELON'], ['WATER', 'PROOF'],
  ['WATER', 'COLOR'], ['UNDER', 'WATER'],
  ['UNDER', 'WATER'], ['UNDER', 'GROUND'], ['UNDER', 'DOG'], ['UNDER', 'LINE'],
  ['UNDER', 'STUDY'], ['UNDER', 'PASS'], ['UNDER', 'PASS'],
  ['DOG', 'HOUSE'], ['UNDER', 'DOG'], ['DOG', 'TAG'], ['WATCH', 'DOG'],
  ['DOG', 'WOOD'],
  ['CAT', 'FISH'], ['CAT', 'WALK'], ['CAT', 'NAP'], ['COPY', 'CAT'],
  ['CAT', 'NIP'],
  ['FISH', 'BOWL'], ['CAT', 'FISH'], ['STAR', 'FISH'], ['FISH', 'HOOK'],
  ['FISH', 'NET'], ['SWORD', 'FISH'], ['FISH', 'POND'],
  ['STAR', 'FISH'], ['STAR', 'LIGHT'], ['STAR', 'DUST'],
  ['SHOOTING', 'STAR'], ['MOVIE', 'STAR'],
  ['STAR', 'LIGHT'], ['MOON', 'LIGHT'], ['MOON', 'SHINE'], ['MOON', 'STONE'],
  ['HONEY', 'MOON'], ['MOON', 'WALK'],
  ['SUN', 'SHINE'], ['MOON', 'SHINE'], 
  ['CROSS', 'WALK'], ['CROSS', 'WORD'], ['CROSS', 'ROAD'], ['CROSS', 'FIRE'],
  ['CROSS', 'BOW'], ['CROSS', 'OVER'],
  ['ROAD', 'BLOCK'], ['ROAD', 'SIDE'], ['ROAD', 'WAY'], ['ROAD', 'KILL'],
  ['ROAD', 'RUNNER'],
  ['BLOCK', 'HOUSE'], ['ROAD', 'BLOCK'], ['BLOCK', 'BUSTER'], ['BLOCK', 'CHAIN'],
  ['CHAIN', 'LINK'], ['CHAIN', 'SAW'], ['CHAIN', 'MAIL'], ['CHAIN', 'SMOKE'],
  ['SMOKE', 'STACK'], ['CHAIN', 'SMOKE'], ['SMOKE', 'SCREEN'], ['SMOKE', 'HOUSE'],
  ['STACK', 'UP'], ['SMOKE', 'STACK'], ['HAY', 'STACK'],
  ['HAY', 'STACK'], ['HAY', 'LOFT'], ['HAY', 'RIDE'], ['HAY', 'WIRE'],
  ['WIRE', 'TAP'], ['HAY', 'WIRE'], ['WIRE', 'WORM'], ['BARB', 'WIRE'],
  ['TAP', 'ROOM'], ['WIRE', 'TAP'], ['TAP', 'WATER'], ['TAP', 'DANCE'],
  ['DANCE', 'FLOOR'], ['TAP', 'DANCE'], ['DANCE', 'HALL'],
  ['FLOOR', 'BOARD'], ['DANCE', 'FLOOR'], ['FLOOR', 'PLAN'], ['FLOOR', 'MAT'],
  ['HALL', 'WAY'], ['DANCE', 'HALL'], ['HALL', 'MARK'], ['TOWN', 'HALL'],
  ['MARK', 'DOWN'], ['HALL', 'MARK'], ['BOOK', 'MARK'], ['WATER', 'MARK'],
  ['DOWN', 'HILL'], ['MARK', 'DOWN'], ['DOWN', 'TOWN'], ['DOWN', 'POUR'],
  ['DOWN', 'FALL'], ['DOWN', 'STAIRS'], ['DOWN', 'SIZE'],
  ['TOWN', 'HALL'], ['DOWN', 'TOWN'], ['TOWN', 'SHIP'], ['TOWN', 'HOUSE'],
  ['SHIP', 'YARD'], ['TOWN', 'SHIP'], ['SHIP', 'WRECK'], ['SHIP', 'MATE'],
  ['FLAG', 'SHIP'],
  ['WRECK', 'AGE'], ['SHIP', 'WRECK'],
  ['STAIR', 'CASE'], ['DOWN', 'STAIRS'], ['STAIR', 'WELL'], ['UP', 'STAIRS'],
  ['UP', 'HILL'], ['UP', 'STAIRS'], ['UP', 'TOWN'], ['UP', 'ROOT'],
  ['UP', 'GRADE'], ['UP', 'RIGHT'], ['UP', 'SIDE'],
  ['UP', 'TOWN'], ['UP', 'SIDE'], ['SIDE', 'SHOW'],
  ['RIGHT', 'WAY'], ['UP', 'RIGHT'], ['RIGHT', 'HAND'], ['COPY', 'RIGHT'],
  ['HAND', 'SHAKE'], ['RIGHT', 'HAND'], ['HAND', 'BALL'], ['HAND', 'BOOK'],
  ['HAND', 'MADE'], ['HAND', 'BAG'], ['HAND', 'CUFF'], ['HAND', 'GUN'],
  ['HAND', 'OUT'], ['HAND', 'RAIL'], ['HAND', 'WRITING'],
  ['GUN', 'POWDER'], ['HAND', 'GUN'], ['GUN', 'SHOT'], ['GUN', 'POINT'],
  ['SHOT', 'GUN'], ['GUN', 'SHOT'], ['SNAP', 'SHOT'], ['SHOT', 'PUT'],
  ['UP', 'SHOT'],
  ['SNAP', 'SHOT'], ['SNAP', 'SHOT'], ['SNAP', 'DRAGON'], ['SNAP', 'SHOT'],

  // Second batch, added 2026-11-05: user said the puzzles were getting
  // repetitive even after the 2026-11-03 cooldown fix (see buildChain's
  // comments). Root cause the cooldown alone couldn't fix: several of
  // the graph's busiest sinks (BOARD, WAY, GROUND) had exactly ONE
  // outgoing edge, so any chain reaching them was forced down that one
  // path regardless of cooldown state. Gave those real second options
  // (BOARD->GAME/ROOM, WAY->WARD/LAY, GROUND->HOG) and added ~80 new
  // real compound-word edges across fresh families (fast food, sports,
  // travel, household, weather) that didn't exist in the graph at all
  // before, nearly doubling available vocabulary (332->407 words) so
  // the cooldown mechanism has more fresh material to rotate through.
  ['BOARD', 'GAME'], ['BOARD', 'ROOM'], ['WAY', 'WARD'], ['WAY', 'LAY'], ['GROUND', 'HOG'],
  ['BOX', 'CUTTER'],
  ['HAM', 'BURGER'], ['HAM', 'STER'], ['CHEESE', 'BURGER'], ['CHEESE', 'CAKE'],
  ['CORN', 'DOG'], ['HOT', 'DOG'], ['HOT', 'CAKE'], ['HOT', 'SHOT'], ['HOT', 'SPOT'],
  ['FRENCH', 'FRY'],
  ['CANDY', 'CANE'], ['CANDY', 'BAR'], ['BAR', 'TENDER'],
  ['BUBBLE', 'GUM'], ['GUM', 'DROP'],
  ['TEDDY', 'BEAR'], ['POLAR', 'BEAR'], ['GRIZZLY', 'BEAR'], ['BEAR', 'SKIN'], ['BEAR', 'CLAW'],
  ['SEA', 'GULL'],
  ['RASP', 'BERRY'], ['CRAN', 'BERRY'], ['GRANOLA', 'BAR'],
  ['FRUIT', 'PUNCH'], ['PUNCH', 'LINE'], ['LINE', 'UP'],
  ['HONEY', 'DEW'],
  ['BROOM', 'CLOSET'], ['LAUNDRY', 'ROOM'], ['LAUNDRY', 'BASKET'],
  ['GARBAGE', 'TRUCK'], ['TRUCK', 'LOAD'],
  ['RECYCLING', 'BIN'], ['PICTURE', 'FRAME'], ['CANDLE', 'STICK'],
  ['CEILING', 'FAN'], ['FAN', 'CLUB'],
  ['GARAGE', 'SALE'], ['GARAGE', 'DOOR'],
  ['LOCKER', 'ROOM'],
  ['HOCKEY', 'STICK'], ['GOLF', 'CLUB'], ['GOLF', 'COURSE'], ['TENNIS', 'COURT'],
  ['TRACK', 'MEET'], ['FINISH', 'LINE'], ['GOAL', 'LINE'], ['GOAL', 'POST'],
  ['SPRING', 'TIME'], ['SPRING', 'BREAK'], ['BREAK', 'FAST'], ['BREAK', 'DOWN'], ['BREAK', 'OUT'],
  ['SUMMER', 'TIME'], ['WINTER', 'TIME'], ['TIME', 'OUT'], ['TIME', 'LINE'],
  ['HEAT', 'STROKE'],
  ['BUS', 'STOP'], ['STOP', 'WATCH'],
  ['PARKING', 'LOT'], ['PARKING', 'METER'],
  ['TRAFFIC', 'JAM'], ['TRAFFIC', 'LIGHT'],
  ['SPEED', 'LIMIT'],
  ['BRIEF', 'CASE'],
  ['VIDEO', 'GAME'], ['GAME', 'SHOW'],
  ['JIGSAW', 'PUZZLE'], ['SEE', 'SAW'],
  ['NORTH', 'STAR'],
  ['DESERT', 'ISLAND'], ['LAND', 'SLIDE'], ['MUD', 'SLIDE'],

  // Third batch, added 2026-11-16: user said similar words were still
  // showing up daily even after the 11-03/11-05 fixes. Checked what the
  // user actually experienced: 154 of the 167 played days predate both
  // fixes entirely (can't touch already-played content), and even the
  // 11 days that DID use the fixed generator still showed some words
  // (BACK, WORK, PLAY, MARK, BOOK, DOWN) repeating every ~3-4 days,
  // real, not just stale perception, since 407 words wasn't quite deep
  // enough for a 7-day cooldown to fully hide. Two more structural
  // fixes plus a much bigger infusion this time:
  // - MARK had the same single-out-edge chokepoint shape as the
  //   11-05 BOARD/WAY/GROUND fixes (only MARK->DOWN existed) - gave it
  //   MARK->UP too.
  // - ~216 new edges across fresh families (school, farm/outdoors,
  //   family relations, sports scoring, money, vehicles, tools),
  //   deliberately avoiding ROOM, BOARD, STICK, MATE, HOLE and WAY -
  //   the words already identified as overloaded - instead of
  //   funneling more feeders into them. Vocabulary roughly doubles
  //   again: 407 -> 555 words.
  ['MARK', 'UP'], ['SCHOOL', 'BUS'], ['SCHOOL', 'YARD'], ['SCHOOL', 'GIRL'],
  ['SCHOOL', 'HOUSE'], ['SCHOOL', 'WORK'], ['CITY', 'SCAPE'], ['CITY', 'HALL'],
  ['CITY', 'BLOCK'], ['CITY', 'WIDE'], ['GARDEN', 'PARTY'], ['GARDEN', 'HOSE'],
  ['MUSIC', 'BOX'], ['DANCE', 'STUDIO'], ['DANCE', 'PARTY'], ['GOAL', 'KEEPER'],
  ['TRACK', 'SUIT'], ['FIELD', 'TRIP'], ['FIELD', 'GOAL'], ['FIELD', 'HOUSE'],
  ['DEW', 'DROP'], ['FOG', 'HORN'], ['FROST', 'BITE'], ['SALAD', 'BAR'],
  ['WAFFLE', 'IRON'], ['MILK', 'SHAKE'], ['SHAKE', 'UP'], ['SODA', 'POP'],
  ['DESK', 'TOP'], ['LAP', 'TOP'], ['TOP', 'HAT'], ['NOTE', 'PAD'],
  ['WHITE', 'WASH'], ['WHITE', 'OUT'], ['BLACK', 'SMITH'], ['BLACK', 'BERRY'],
  ['BUTTER', 'FLY'], ['DRAGON', 'FLY'], ['LADY', 'BUG'], ['SPIDER', 'WEB'],
  ['COB', 'WEB'], ['WEB', 'SITE'], ['BEE', 'HIVE'], ['FOX', 'HOLE'],
  ['RATTLE', 'SNAKE'], ['MOUSE', 'TRAP'], ['JET', 'LAG'], ['SUB', 'MARINE'],
  ['TAXI', 'CAB'], ['LUGGAGE', 'RACK'], ['ROCKET', 'SHIP'], ['GRAND', 'CANYON'],
  ['GRAND', 'PARENT'], ['GRAND', 'FATHER'], ['GRAND', 'MOTHER'], ['STEP', 'FATHER'],
  ['STEP', 'MOTHER'], ['GOD', 'FATHER'], ['GOD', 'MOTHER'], ['GOD', 'SEND'],
  ['FOSTER', 'CHILD'], ['FOSTER', 'HOME'], ['TWIN', 'BED'], ['RIVER', 'BANK'],
  ['LAKE', 'FRONT'], ['LAKE', 'SIDE'], ['OCEAN', 'FRONT'], ['BEACH', 'FRONT'],
  ['BEACH', 'BALL'], ['BEACH', 'HOUSE'], ['BEACH', 'COMBER'], ['COAST', 'LINE'],
  ['COAST', 'GUARD'], ['FOREST', 'FIRE'], ['JUNGLE', 'GYM'], ['CAVE', 'MAN'],
  ['CAVE', 'IN'], ['CLOCK', 'WORK'], ['CLOCK', 'TOWER'], ['GLASS', 'BLOWER'],
  ['GLASS', 'HOUSE'], ['GLASS', 'WARE'], ['PAPER', 'WEIGHT'], ['PAPER', 'CUT'],
  ['PAPER', 'TRAIL'], ['PAPER', 'BACK'], ['PAPER', 'WORK'], ['STONE', 'MASON'],
  ['CROSS', 'CHECK'], ['KING', 'DOM'], ['KING', 'PIN'], ['QUEEN', 'BEE'],
  ['FAST', 'BALL'], ['CURVE', 'BALL'], ['FOUL', 'BALL'], ['LAY', 'UP'],
  ['SLAM', 'DUNK'], ['FREE', 'THROW'], ['KICK', 'OFF'], ['FACE', 'OFF'],
  ['TIME', 'KEEPER'], ['TIME', 'TABLE'], ['TIME', 'ZONE'], ['TIME', 'FRAME'],
  ['TIME', 'STAMP'], ['TIME', 'SHARE'], ['MONEY', 'BAG'], ['MONEY', 'MAKER'],
  ['PIGGY', 'BANK'], ['BANK', 'ROLL'], ['FARM', 'YARD'], ['FARM', 'STAND'],
  ['FARM', 'WORKER'], ['FARM', 'LAND'], ['TRAIL', 'BLAZER'], ['TRAIL', 'HEAD'],
  ['TRAIN', 'WRECK'], ['TRAIN', 'YARD'], ['BOAT', 'LOAD'], ['CAR', 'SICK'],
  ['CAR', 'JACK'], ['BIKE', 'RACK'], ['ROAD', 'MAP'], ['ROAD', 'TRIP'],
  ['DRAW', 'BRIDGE'], ['BAG', 'PIPE'], ['BEAT', 'BOX'], ['BELT', 'WAY'],
  ['BENCH', 'MARK'], ['BITE', 'SIZE'], ['BLOCK', 'HEAD'], ['BONE', 'HEAD'],
  ['BOW', 'TIE'], ['BREAD', 'BOX'], ['BREAD', 'WINNER'], ['BROW', 'BEAT'],
  ['BRUSH', 'FIRE'], ['BURN', 'OUT'], ['BUTTON', 'HOLE'], ['CAKE', 'WALK'],
  ['CASE', 'WORK'], ['CASE', 'LOAD'], ['CAST', 'AWAY'], ['CAST', 'OFF'],
  ['CHAIR', 'LIFT'], ['COAT', 'TAIL'], ['COMB', 'OVER'], ['COVER', 'UP'],
  ['COVER', 'ALL'], ['CROW', 'BAR'], ['CUFF', 'LINK'], ['DIVE', 'BOMB'],
  ['FLIP', 'BOOK'], ['FLIP', 'SIDE'], ['FOOD', 'COURT'], ['HAT', 'TRICK'],
  ['HIVE', 'MIND'], ['HOG', 'WASH'], ['LETTER', 'HEAD'], ['LETTER', 'BOX'],
  ['LIFT', 'OFF'], ['LOCK', 'DOWN'], ['LOCK', 'SMITH'], ['LOCK', 'OUT'],
  ['LOCK', 'UP'], ['LOG', 'JAM'], ['LOG', 'BOOK'], ['LONG', 'HAND'],
  ['LONG', 'SHOT'], ['LOOK', 'OUT'], ['MEAL', 'TIME'], ['MILL', 'STONE'],
  ['PEN', 'PAL'], ['PEN', 'KNIFE'], ['PILE', 'UP'], ['POCKET', 'BOOK'],
  ['POCKET', 'KNIFE'], ['POINT', 'BLANK'], ['POINT', 'GUARD'], ['PORT', 'HOLE'],
  ['READ', 'OUT'], ['ROOT', 'BEER'], ['SEED', 'BED'], ['SHAKE', 'DOWN'],
  ['SHORE', 'LINE'], ['SIZE', 'UP'], ['SNAKE', 'BITE'], ['SNAKE', 'SKIN'],
  ['SPIN', 'OFF'], ['STAGE', 'COACH'], ['STREAM', 'LINE'], ['TALK', 'BACK'],
  ['TALK', 'SHOW'], ['TONE', 'DEAF'], ['TOW', 'TRUCK'], ['TRIP', 'WIRE'],
  ['WEIGHT', 'LOSS'], ['WHEEL', 'HOUSE'], ['WHEEL', 'BARROW'], ['WORD', 'PLAY'],
  ['MID', 'AIR'], ['POT', 'BELLY'], ['PLAY', 'BILL'], ['WILD', 'CAT'],
  ['CORN', 'COB'], ['BLUE', 'COLLAR'], ['WHITE', 'COLLAR'], ['SNOW', 'DRIFT'],
  ['FISH', 'EYE'], ['EYE', 'GLASS'], ['OVER', 'LAP'], ['OVER', 'RUN'],
  ['UNDER', 'SCORE'], ['OFF', 'SPRING'], ['OFF', 'WHITE'], ['TAIL', 'WIND'],

  // Fourth batch, 2026-11-24. Earlier batches mostly added words with
  // links in only ONE direction, so just 164 of 555 words could sit
  // mid-chain. These edges turn dead ends into bridges. When adding
  // more, prefer words that end up with links both in and out.
  ['FLY', 'WHEEL'], ['FLY', 'PAPER'], ['FLY', 'SWATTER'], ['WOOD', 'LAND'],
  ['WOOD', 'CHUCK'], ['WOOD', 'PECKER'], ['WOOD', 'WIND'], ['WOOD', 'SHOP'],
  ['WOOD', 'SHED'], ['WOOD', 'PILE'], ['MASTER', 'PIECE'], ['MASTER', 'MIND'],
  ['MASTER', 'CLASS'], ['MASTER', 'KEY'], ['MASTER', 'PLAN'], ['PIECE', 'MEAL'],
  ['PIECE', 'WORK'], ['SHOP', 'KEEPER'], ['SHOP', 'LIFT'], ['FRIEND', 'SHIP'],
  ['TOWER', 'BLOCK'], ['HOOD', 'WINK'], ['LIFE', 'GUARD'],
  ['LIFE', 'STYLE'], ['LIFE', 'BOAT'], ['LIFE', 'TIME'], ['LIFE', 'LINE'],
  ['LIFE', 'LONG'], ['LIFE', 'JACKET'], ['LIFE', 'RAFT'], ['STYLE', 'SHEET'],
  ['SHEET', 'ROCK'], ['SHEET', 'MUSIC'], ['SHEET', 'METAL'], ['METAL', 'WORK'],
  ['MUSIC', 'VIDEO'], ['MUSIC', 'STAND'], ['MUSIC', 'HALL'], ['WORM', 'HOLE'],
  ['WORM', 'WOOD'], ['PACK', 'RAT'], ['PACK', 'HORSE'], ['RAT', 'RACE'],
  ['RAT', 'TRAP'], ['RACE', 'TRACK'], ['RACE', 'CAR'], ['RACE', 'WAY'],
  ['TRACK', 'BALL'], ['SUIT', 'CASE'], ['STORE', 'FRONT'], ['STORE', 'ROOM'],
  ['STORE', 'KEEPER'], ['FRONT', 'PAGE'], ['FRONT', 'DOOR'], ['FRONT', 'RUNNER'],
  ['FRONT', 'LINE'], ['PAGE', 'TURNER'], ['STICK', 'BALL'], ['STICK', 'PIN'],
  ['STICK', 'UP'], ['OFFICE', 'CHAIR'], ['PARTY', 'LINE'], ['PARTY', 'ANIMAL'],
  ['ANIMAL', 'FARM'], ['ANIMAL', 'KINGDOM'], ['HOLE', 'PUNCH'], ['LACE', 'UP'],
  ['BRIDGE', 'HEAD'], ['BRIDGE', 'WORK'], ['NAIL', 'POLISH'], ['NAIL', 'GUN'],
  ['NAIL', 'FILE'], ['FILE', 'NAME'], ['FILE', 'CABINET'], ['NAME', 'SAKE'],
  ['NAME', 'TAG'], ['NAME', 'PLATE'], ['NAME', 'DROP'], ['SHOW', 'CASE'],
  ['SHOW', 'DOWN'], ['SHOW', 'OFF'], ['SHOW', 'BOAT'], ['SHOW', 'ROOM'],
  ['SHOW', 'TIME'], ['SHOW', 'PIECE'], ['ROCK', 'STAR'], ['ROCK', 'BAND'],
  ['ROCK', 'BOTTOM'], ['ROCK', 'SLIDE'], ['BAND', 'WAGON'], ['BAND', 'STAND'],
  ['BAND', 'WIDTH'], ['BAND', 'AID'], ['BOTTOM', 'LINE'], ['SPREAD', 'SHEET'],
  ['WALL', 'PAPER'], ['WALL', 'FLOWER'], ['WALL', 'STREET'], ['STREET', 'CAR'],
  ['STREET', 'LIGHT'], ['STREET', 'WISE'], ['STREET', 'SMART'], ['SAW', 'DUST'],
  ['SAW', 'MILL'], ['SAW', 'HORSE'], ['LINK', 'UP'], ['RISE', 'UP'],
  ['DROP', 'OUT'], ['DROP', 'KICK'], ['PIPE', 'LINE'], ['PIPE', 'DREAM'],
  ['PIPE', 'CLEANER'], ['DREAM', 'LAND'], ['DREAM', 'BOAT'], ['DREAM', 'CATCHER'],
  ['COLOR', 'BLIND'], ['COLOR', 'WHEEL'], ['BLIND', 'FOLD'], ['BLIND', 'SIDE'],
  ['BLIND', 'SPOT'], ['BLIND', 'DATE'], ['DATE', 'LINE'], ['DATE', 'NIGHT'],
  ['DATE', 'BOOK'], ['NIGHT', 'FALL'], ['NIGHT', 'CLUB'], ['NIGHT', 'MARE'],
  ['NIGHT', 'STAND'], ['NIGHT', 'TIME'], ['NIGHT', 'LIGHT'], ['NIGHT', 'CAP'],
  ['NIGHT', 'OWL'], ['NIGHT', 'SHIFT'], ['SHIFT', 'KEY'], ['CAP', 'SIZE'],
  ['CAP', 'GUN'], ['TAG', 'LINE'], ['TAG', 'ALONG'], ['BOWL', 'CUT'],
  ['CUT', 'THROAT'], ['CUT', 'BACK'], ['CUT', 'OFF'], ['CUT', 'OUT'],
  ['CUT', 'GLASS'], ['DUST', 'PAN'], ['DUST', 'BOWL'], ['DUST', 'STORM'],
  ['PAN', 'CAKE'], ['PAN', 'HANDLE'], ['HANDLE', 'BAR'], ['STORM', 'CLOUD'],
  ['STORM', 'DOOR'], ['CLOUD', 'BURST'], ['CLUB', 'HOUSE'], ['CLUB', 'FOOT'],
  ['CLUB', 'SANDWICH'], ['SALE', 'PRICE'], ['PRICE', 'TAG'], ['PRICE', 'WAR'],
  ['WAR', 'PATH'], ['WAR', 'SHIP'], ['WAR', 'HEAD'], ['WAR', 'LOCK'],
  ['WAR', 'PLANE'], ['PATH', 'FINDER'], ['PLANE', 'CRASH'], ['CRASH', 'LAND'],
  ['CRASH', 'COURSE'], ['CRASH', 'DIET'], ['CRASH', 'TEST'], ['COURSE', 'WORK'],
  ['COURSE', 'BOOK'], ['DIET', 'PLAN'], ['DIET', 'SODA'], ['TEST', 'TUBE'],
  ['TEST', 'DRIVE'], ['TUBE', 'TOP'], ['TUBE', 'SOCK'], ['SOCK', 'PUPPET'],
  ['SOCK', 'DRAWER'], ['DRIVE', 'THRU'], ['DRIVE', 'SHAFT'], ['DRIVE', 'TRAIN'],
  ['TRAIN', 'TRACK'], ['TRAIN', 'STATION'], ['TRAIN', 'SET'], ['STATION', 'WAGON'],
  ['STATION', 'MASTER'], ['WAGON', 'WHEEL'], ['WAGON', 'TRAIN'], ['WHEEL', 'CHAIR'],
  ['WHEEL', 'BASE'], ['CHAIR', 'PERSON'], ['BASE', 'LINE'], ['BASE', 'BOARD'],
  ['BASE', 'CAMP'], ['CAMP', 'FIRE'], ['CAMP', 'SITE'], ['CAMP', 'OUT'],
  ['CAMP', 'STOVE'], ['SITE', 'MAP'], ['SITE', 'VISIT'], ['MAP', 'MAKER'],
  ['STOVE', 'TOP'], ['STOVE', 'PIPE'], ['TOP', 'SOIL'], ['TOP', 'COAT'],
  ['TOP', 'KNOT'], ['TOP', 'NOTCH'], ['TOP', 'SIDE'], ['TOP', 'SECRET'],
  ['SECRET', 'AGENT'], ['SECRET', 'SAUCE'], ['SAUCE', 'PAN'], ['KNOT', 'HOLE'],
  ['COAT', 'ROOM'], ['COAT', 'RACK'], ['COAT', 'HANGER'], ['JAM', 'SESSION'],
  ['JAM', 'PACKED'], ['SLIDE', 'SHOW'], ['SLIDE', 'RULE'], ['RULE', 'BOOK'],
  ['IRON', 'CLAD'], ['IRON', 'MAN'], ['IRON', 'ORE'], ['POP', 'CORN'],
  ['POP', 'GUN'], ['POP', 'STAR'], ['POP', 'UP'], ['POP', 'QUIZ'],
  ['CORN', 'FIELD'], ['CORN', 'BREAD'], ['CORN', 'STARCH'], ['CORN', 'MEAL'],
  ['CORN', 'BALL'], ['CORN', 'STALK'], ['BREAD', 'BASKET'], ['BREAD', 'CRUMB'],
  ['BREAD', 'LINE'], ['QUIZ', 'SHOW'], ['WASH', 'CLOTH'], ['WASH', 'ROOM'],
  ['WASH', 'BOARD'], ['WASH', 'OUT'], ['WASH', 'BASIN'], ['WASH', 'TUB'],
  ['NAPKIN', 'RING'], ['RING', 'LEADER'], ['RING', 'MASTER'], ['RING', 'TONE'],
  ['RING', 'SIDE'], ['RING', 'FINGER'], ['RING', 'TOSS'], ['TONE', 'ARM'],
  ['TOSS', 'UP'], ['BUG', 'BEAR'], ['BUG', 'SPRAY'], ['BUG', 'BITE'],
  ['SPRAY', 'PAINT'], ['SPRAY', 'TAN'], ['PAINT', 'BRUSH'], ['PAINT', 'BALL'],
  ['PAINT', 'JOB'], ['BRUSH', 'OFF'], ['BRUSH', 'STROKE'], ['JOB', 'HUNT'],
  ['JOB', 'SITE'], ['HUNT', 'DOWN'], ['SEND', 'OFF'], ['TABLE', 'CLOTH'],
  ['TABLE', 'SPOON'], ['TABLE', 'TOP'], ['TABLE', 'TENNIS'], ['TABLE', 'SALT'],
  ['SPOON', 'FEED'], ['FEED', 'BAG'], ['FEED', 'STOCK'], ['STOCK', 'PILE'],
  ['STOCK', 'BROKER'], ['STOCK', 'ROOM'], ['STOCK', 'YARD'], ['STOCK', 'POT'],
  ['STOCK', 'CAR'], ['PILE', 'DRIVER'], ['SEAT', 'BELT'],
  ['BELT', 'LOOP'], ['BELT', 'BUCKLE'], ['BUCKLE', 'UP'], ['SALT', 'WATER'],
  ['SALT', 'SHAKER'], ['SALT', 'LAKE'], ['LAKE', 'BED'], ['LAKE', 'HOUSE'],
  ['WATER', 'FRONT'], ['WATER', 'WAY'], ['WATER', 'SHED'], ['WATER', 'BED'],
  ['WATER', 'WHEEL'], ['WATER', 'LINE'], ['WATER', 'LOGGED'], ['WATER', 'SLIDE'],
  ['WATER', 'BUFFALO'], ['ROLL', 'CALL'], ['ROLL', 'BACK'], ['ROLL', 'OVER'],
  ['CALL', 'BACK'], ['CALL', 'CENTER'], ['CENTER', 'FOLD'], ['CENTER', 'PIECE'],
  ['CENTER', 'FIELD'], ['CENTER', 'STAGE'], ['FOLD', 'OUT'], ['FIELD', 'MOUSE'],
  ['FIELD', 'WORK'], ['FIELD', 'STONE'], ['MOUSE', 'PAD'], ['MOUSE', 'HOLE'],
  ['PAD', 'LOCK'], ['LOCK', 'JAW'], ['LOCK', 'STEP'], ['TIE', 'BREAK'],
  ['TIE', 'DYE'], ['TIE', 'DOWN'], ['TIE', 'CLIP'], ['COLLAR', 'BONE'],
  ['BONE', 'DRY'], ['DRY', 'CLEAN'], ['DRY', 'WALL'], ['DRY', 'RUN'],
  ['DRY', 'DOCK'], ['DOCK', 'SIDE'], ['DOCK', 'YARD'], ['CLEAN', 'CUT'],
  ['CLEAN', 'UP'], ['CLEAN', 'SLATE'], ['AGE', 'GROUP'], ['AGE', 'LESS'],
  ['GROUP', 'CHAT'], ['GROUP', 'THINK'], ['CHAT', 'ROOM'], ['TRICK', 'SHOT'],
  ['MIND', 'SET'], ['MIND', 'GAME'], ['SET', 'UP'],
  ['SET', 'LIST'], ['LIST', 'PRICE'], ['GAME', 'PLAN'], ['GAME', 'BOY'],
  ['GAME', 'KEEPER'], ['GAME', 'DAY'], ['GAME', 'OVER'], ['GAME', 'POINT'],
  ['GAME', 'FACE'], ['DAY', 'DREAM'], ['DAY', 'BREAK'], ['DAY', 'TIME'],
  ['DAY', 'BED'], ['DAY', 'CARE'], ['DAY', 'TRIP'], ['CARE', 'GIVER'],
  ['CARE', 'FREE'], ['CARE', 'TAKER'], ['TIME', 'LESS'], ['TIME', 'LAPSE'],
  ['TIME', 'BOMB'], ['TIME', 'SHIFT'], ['BOMB', 'SHELL'], ['SHELL', 'FISH'],
  ['SHELL', 'SHOCK'], ['SHOCK', 'WAVE'], ['WAVE', 'LENGTH'], ['WAVE', 'POOL'],
  ['POOL', 'TABLE'], ['POOL', 'PARTY'], ['POOL', 'ROOM'], ['POOL', 'CUE'],
  ['CUE', 'BALL'], ['CUE', 'CARD'], ['CUE', 'STICK'], ['CARD', 'HOLDER'],
  ['CARD', 'GAME'], ['CARD', 'SHARP'], ['SHARP', 'SHOOTER'], ['AIR', 'PLANE'],
  ['AIR', 'PORT'], ['AIR', 'LINE'], ['AIR', 'BAG'], ['AIR', 'TIGHT'],
  ['AIR', 'CRAFT'], ['AIR', 'HEAD'], ['AIR', 'SHIP'], ['AIR', 'WAVE'],
  ['AIR', 'BRUSH'], ['AIR', 'BORNE'], ['AIR', 'FARE'], ['CRAFT', 'BEER'],
  ['CRAFT', 'FAIR'], ['BEER', 'BELLY'], ['BEER', 'GARDEN'], ['BEER', 'PONG'],
  ['BELLY', 'BUTTON'], ['BELLY', 'FLOP'], ['BELLY', 'ACHE'], ['BELLY', 'DANCE'],
  ['GARDEN', 'GNOME'], ['GARDEN', 'SNAKE'], ['KNIFE', 'POINT'], ['KNIFE', 'FIGHT'],
  ['FIGHT', 'CLUB'], ['FIGHT', 'SONG'], ['SONG', 'BIRD'], ['SONG', 'BOOK'],
  ['SONG', 'WRITER'], ['BIRD', 'HOUSE'], ['BIRD', 'BATH'], ['BIRD', 'SEED'],
  ['BIRD', 'CAGE'], ['BIRD', 'BRAIN'], ['BRAIN', 'STORM'], ['BRAIN', 'WASH'],
  ['BRAIN', 'WAVE'], ['BRAIN', 'CHILD'], ['BRAIN', 'POWER'], ['BRAIN', 'STEM'],
  ['DEAD', 'LINE'], ['DEAD', 'LOCK'], ['DEAD', 'BEAT'], ['DEAD', 'BOLT'],
  ['DEAD', 'PAN'], ['DEAD', 'END'], ['DEAD', 'WOOD'], ['DEAD', 'LIFT'],
  ['END', 'ZONE'], ['END', 'GAME'], ['ZONE', 'OUT'], ['BOLT', 'CUTTER'],
  ['BOLT', 'HOLE'], ['BEAT', 'DOWN'], ['BATH', 'TUB'], ['BATH', 'ROBE'],
  ['BATH', 'MAT'], ['BATH', 'HOUSE'], ['BATH', 'WATER'], ['COACH', 'LIGHT'],
  ['BLACK', 'JACK'], ['BLACK', 'BIRD'], ['BLACK', 'OUT'], ['BLACK', 'TOP'],
  ['BLACK', 'BELT'], ['BLACK', 'MARKET'], ['BLACK', 'TIE'], ['BLACK', 'BALL'],
  ['BLACK', 'HEAD'], ['JACK', 'HAMMER'], ['JACK', 'KNIFE'], ['JACK', 'RABBIT'],
  ['JACK', 'FRUIT'], ['HAMMER', 'HEAD'], ['HAMMER', 'LOCK'], ['RABBIT', 'HOLE'],
  ['RABBIT', 'FOOT'], ['RABBIT', 'HUTCH'], ['FRUIT', 'CAKE'], ['FRUIT', 'FLY'],
  ['FRUIT', 'BAT'], ['FRUIT', 'SALAD'], ['BAT', 'MAN'], ['BAT', 'WING'],
  ['BAT', 'CAVE'], ['WING', 'SPAN'], ['WING', 'MAN'], ['WING', 'NUT'],
  ['WING', 'TIP'], ['NUT', 'SHELL'], ['NUT', 'CRACKER'], ['NUT', 'CASE'],
  ['NUT', 'MEG'], ['CRACKER', 'JACK'], ['CRACKER', 'BARREL'], ['BARREL', 'ROLL'],
  ['BARREL', 'RACE'], ['SALAD', 'DRESSING'], ['SALAD', 'FORK'], ['SALAD', 'BOWL'],
  ['FORK', 'LIFT'], ['HEAD', 'LINE'], ['HEAD', 'BAND'], ['HEAD', 'STAND'],
  ['HEAD', 'ACHE'], ['HEAD', 'MASTER'], ['HEAD', 'PHONE'], ['HEAD', 'ROOM'],
  ['HEAD', 'REST'], ['HEAD', 'START'], ['HEAD', 'STRONG'], ['HEAD', 'WAY'],
  ['HEAD', 'HUNTER'], ['HEAD', 'BOARD'], ['HEAD', 'FIRST'], ['PHONE', 'BOOK'],
  ['PHONE', 'BOOTH'], ['PHONE', 'CALL'], ['PHONE', 'CASE'], ['PHONE', 'TAG'],
  ['FIRST', 'AID'], ['FIRST', 'CLASS'], ['FIRST', 'BASE'], ['FIRST', 'HAND'],
  ['FIRST', 'DATE'], ['AID', 'STATION'], ['CLASS', 'ACT'], ['CLASS', 'RING'],
  ['CLASS', 'TRIP'], ['ACT', 'OUT'], ['START', 'UP'], ['START', 'LINE'],
  ['CAKE', 'POP'], ['CAKE', 'PAN'], ['CAKE', 'BATTER'], ['CAKE', 'STAND'],
  ['STAND', 'OFF'], ['STAND', 'STILL'], ['STAND', 'UP'], ['STAND', 'BY'],
  ['STILL', 'LIFE'], ['STILL', 'WATER'], ['BATTER', 'UP'], ['LAP', 'DOG'],
  ['LAP', 'DANCE'], ['DOG', 'FIGHT'], ['DOG', 'SLED'], ['DOG', 'EAR'],
  ['DOG', 'TIRED'], ['DOG', 'CATCHER'], ['DOG', 'FOOD'], ['DOG', 'COLLAR'],
  ['EAR', 'RING'], ['EAR', 'DRUM'], ['EAR', 'WIG'], ['EAR', 'WAX'],
  ['EAR', 'PLUG'], ['EAR', 'MARK'], ['EAR', 'PHONE'], ['EAR', 'SHOT'],
  ['EAR', 'LOBE'], ['DRUM', 'ROLL'], ['DRUM', 'BEAT'], ['DRUM', 'LINE'],
  ['DRUM', 'MAJOR'], ['WAX', 'PAPER'], ['WAX', 'WORK'], ['WAX', 'MUSEUM'],
  ['FOOD', 'CHAIN'], ['FOOD', 'FIGHT'], ['FOOD', 'TRUCK'], ['FOOD', 'BANK'],
  ['BANK', 'NOTE'], ['BANK', 'ACCOUNT'], ['BANK', 'CARD'], ['BANK', 'SHOT'],
  ['BANK', 'TELLER'], ['NOTE', 'WORTHY'], ['NOTE', 'CARD'], ['TRUCK', 'STOP'],
  ['TRUCK', 'DRIVER'], ['STOP', 'GAP'], ['STOP', 'SIGN'], ['STOP', 'OVER'],
  ['SIGN', 'POST'], ['SIGN', 'LANGUAGE'], ['SIGN', 'OFF'], ['SIGN', 'UP'],
  ['POST', 'CARD'], ['POST', 'MARK'], ['POST', 'OFFICE'], ['POST', 'SCRIPT'],
  ['EYE', 'BROW'], ['EYE', 'LID'], ['EYE', 'LASH'], ['EYE', 'SORE'],
  ['EYE', 'PATCH'], ['EYE', 'WITNESS'], ['EYE', 'SHADOW'], ['SHADOW', 'BOX'],
  ['SHADOW', 'PUPPET'], ['PATCH', 'WORK'], ['TOOTH', 'BRUSH'], ['TOOTH', 'PASTE'],
  ['TOOTH', 'PICK'], ['TOOTH', 'FAIRY'], ['TOOTH', 'ACHE'], ['PICK', 'UP'],
  ['PICK', 'POCKET'], ['PICK', 'LOCK'], ['PICK', 'AXE'], ['POCKET', 'WATCH'],
  ['POCKET', 'CHANGE'], ['POCKET', 'SIZE'], ['CHANGE', 'OVER'], ['CHANGE', 'PURSE'],
  ['PURSE', 'STRING'], ['STRING', 'BEAN'], ['STRING', 'CHEESE'], ['BEAN', 'BAG'],
  ['BEAN', 'STALK'], ['BEAN', 'POLE'], ['LUNCH', 'BREAK'], ['LUNCH', 'TIME'],
  ['LUNCH', 'ROOM'], ['LUNCH', 'LADY'], ['LUNCH', 'HOUR'], ['HOUR', 'GLASS'],
  ['HOUR', 'HAND'], ['LADY', 'LUCK'], ['LADY', 'FINGER'], ['POLE', 'VAULT'],
  ['POLE', 'CAT'], ['VAULT', 'DOOR'], ['CHEESE', 'CLOTH'], ['CHEESE', 'STEAK'],
  ['CHEESE', 'BOARD'], ['STEAK', 'HOUSE'], ['STEAK', 'KNIFE'], ['GLASS', 'EYE'],
  ['GLASS', 'WORK'], ['GLASS', 'SLIPPER'], ['GLASS', 'CEILING'], ['FAIRY', 'TALE'],
  ['FAIRY', 'DUST'], ['PASTE', 'BOARD'], ['HAIR', 'CUT'],
  ['HAIR', 'LINE'], ['HAIR', 'BRUSH'], ['HAIR', 'PIN'], ['HAIR', 'NET'],
  ['HAIR', 'SPRAY'], ['HAIR', 'BAND'], ['HAIR', 'DRESSER'], ['HAIR', 'STYLE'],
  ['NET', 'BALL'], ['PIN', 'WHEEL'], ['PIN', 'STRIPE'], ['PIN', 'HOLE'],
  ['PIN', 'HEAD'], ['PIN', 'CUSHION'], ['BUS', 'BOY'], ['BUS', 'DRIVER'],
  ['BUS', 'LINE'], ['BUS', 'PASS'], ['COW', 'BELL'], ['COW', 'GIRL'],
  ['COW', 'HAND'], ['COW', 'HIDE'], ['COW', 'BIRD'], ['HIDE', 'OUT'],
  ['HIDE', 'AWAY'], ['GIRL', 'FRIEND'], ['GIRL', 'SCOUT'], ['GIRL', 'BAND'],
  ['GIRL', 'POWER'], ['BUTTER', 'CUP'], ['BUTTER', 'MILK'], ['BUTTER', 'FINGER'],
  ['BUTTER', 'BALL'], ['BUTTER', 'KNIFE'], ['BUTTER', 'NUT'], ['MILK', 'MAN'],
  ['MILK', 'WEED'], ['MILK', 'MAID'], ['MILK', 'TOOTH'], ['MILK', 'JUG'],
  ['MILK', 'CARTON'], ['WEED', 'WHACKER'], ['CUP', 'CAKE'], ['CUP', 'HOLDER'],
  ['SUGAR', 'CANE'], ['SUGAR', 'RUSH'], ['SUGAR', 'CUBE'], ['SUGAR', 'COAT'],
  ['RUSH', 'HOUR'], ['BROWN', 'SUGAR'], ['BROWN', 'BEAR'], ['BROWN', 'STONE'],
  ['BROWN', 'NOSE'], ['BROWN', 'BAG'], ['NOSE', 'BLEED'], ['NOSE', 'DIVE'],
  ['NOSE', 'RING'], ['NOSE', 'JOB'], ['NOSE', 'PIECE'], ['DIVE', 'BAR'],
  ['BLOOD', 'STREAM'], ['BLOOD', 'HOUND'], ['BLOOD', 'LINE'], ['BLOOD', 'SHOT'],
  ['BLOOD', 'BATH'], ['BLOOD', 'STONE'], ['STREAM', 'BED'], ['COLD', 'CUT'],
  ['COLD', 'FRONT'], ['COLD', 'SHOULDER'], ['COLD', 'SORE'], ['COLD', 'CASE'],
  ['SHOULDER', 'BAG'], ['SHOULDER', 'BLADE'], ['SHOULDER', 'PAD'], ['BLADE', 'RUNNER'],
  ['SEA', 'FOOD'], ['SEA', 'SHELL'], ['SEA', 'SIDE'], ['SEA', 'SHORE'],
  ['SEA', 'WEED'], ['SEA', 'WATER'], ['SEA', 'SICK'], ['SEA', 'PLANE'],
  ['SEA', 'LION'], ['SHORE', 'BIRD'], ['SHORE', 'LEAVE'], ['LION', 'HEART'],
  ['LION', 'FISH'], ['LION', 'TAMER'], ['HEART', 'BEAT'], ['HEART', 'BREAK'],
  ['HEART', 'BURN'], ['HEART', 'LAND'], ['HEART', 'THROB'], ['HEART', 'FELT'],
  ['HEART', 'STRING'], ['HEART', 'WARMING'], ['OUT', 'BREAK'], ['OUT', 'BURST'],
  ['OUT', 'CAST'], ['OUT', 'COME'], ['OUT', 'FIELD'], ['OUT', 'FIT'],
  ['OUT', 'LAW'], ['OUT', 'LINE'], ['OUT', 'LOOK'], ['OUT', 'POST'],
  ['OUT', 'RAGE'], ['OUT', 'RUN'], ['OUT', 'SMART'], ['OUT', 'SPOKEN'],
  ['OUT', 'CRY'], ['OUT', 'HOUSE'], ['OUT', 'BOARD'], ['OUT', 'BID'],
  ['OUT', 'LAST'], ['LAW', 'SUIT'], ['LAW', 'MAKER'], ['LAW', 'SCHOOL'],
  ['LAW', 'ABIDING'], ['CAST', 'IRON'], ['CAST', 'OUT'], ['LAST', 'CALL'],
  ['LAST', 'MINUTE'], ['LAST', 'NAME'], ['CRY', 'BABY'], ['BABY', 'SITTER'],
  ['BABY', 'FACE'], ['BABY', 'FOOD'], ['BABY', 'TOOTH'], ['BABY', 'STEP'],
  ['BABY', 'SHOWER'], ['SHOWER', 'HEAD'], ['SHOWER', 'CURTAIN'], ['SHOWER', 'CAP'],
  ['CURTAIN', 'CALL'], ['CURTAIN', 'ROD'], ['FACE', 'LIFT'],
  ['FACE', 'PAINT'], ['FACE', 'MASK'], ['FACE', 'DOWN'], ['FACE', 'PLANT'],
  ['FACE', 'TIME'], ['PLANT', 'FOOD'], ['PLANT', 'POT'], ['LOOK', 'ALIKE'],
  ['LOOK', 'UP'], ['OVER', 'BOARD'], ['OVER', 'CAST'], ['OVER', 'COAT'],
  ['OVER', 'COME'], ['OVER', 'DUE'], ['OVER', 'FLOW'], ['OVER', 'HEAD'],
  ['OVER', 'HEAR'], ['OVER', 'LAND'], ['OVER', 'LOAD'],
  ['OVER', 'LOOK'], ['OVER', 'NIGHT'], ['OVER', 'PASS'], ['OVER', 'RIDE'],
  ['OVER', 'SIGHT'], ['OVER', 'TIME'], ['OVER', 'TURN'], ['OVER', 'WORK'],
  ['OVER', 'DRAFT'], ['OVER', 'DRAW'], ['OVER', 'DRIVE'], ['TURN', 'TABLE'],
  ['TURN', 'OUT'], ['TURN', 'OVER'], ['TURN', 'PIKE'], ['TURN', 'STILE'],
  ['TURN', 'KEY'], ['DRAW', 'STRING'], ['RIDE', 'SHARE'], ['SIGHT', 'SEER'],
  ['DRAFT', 'PICK'], ['DRAFT', 'HORSE'], ['DOWN', 'LOAD'], ['DOWN', 'BEAT'],
  ['DOWN', 'CAST'], ['DOWN', 'FIELD'], ['DOWN', 'PLAY'], ['DOWN', 'RIVER'],
  ['DOWN', 'SIDE'], ['DOWN', 'STREAM'], ['DOWN', 'TIME'], ['DOWN', 'TURN'],
  ['DOWN', 'WIND'], ['DOWN', 'STAGE'], ['WIND', 'CHIME'], ['WIND', 'FALL'],
  ['WIND', 'SOCK'], ['WIND', 'SURF'], ['WIND', 'BREAKER'], ['SURF', 'SHOP'],
  ['RIVER', 'BOAT'], ['RIVER', 'FRONT'], ['UP', 'BEAT'], ['UP', 'BRINGING'],
  ['UP', 'DATE'], ['UP', 'DRAFT'], ['UP', 'KEEP'], ['UP', 'LIFT'],
  ['UP', 'LOAD'], ['UP', 'RISING'], ['UP', 'ROAR'], ['UP', 'SCALE'],
  ['UP', 'SET'], ['UP', 'STAGE'], ['UP', 'STREAM'], ['UP', 'SWING'],
  ['UP', 'TAKE'], ['UP', 'WIND'], ['UP', 'COMING'], ['SCALE', 'BACK'],
  ['SWING', 'SET'], ['SWING', 'SHIFT'], ['SWING', 'STATE'], ['STATE', 'FAIR'],
  ['STATE', 'HOUSE'], ['STATE', 'PARK'], ['FAIR', 'WAY'], ['FAIR', 'PLAY'],
  ['FAIR', 'GAME'], ['OFF', 'BEAT'], ['OFF', 'SHORE'], ['OFF', 'SIDE'],
  ['OFF', 'SET'], ['OFF', 'LINE'], ['OFF', 'HAND'], ['OFF', 'KEY'],
  ['OFF', 'SHOOT'], ['OFF', 'STAGE'], ['OFF', 'LOAD'], ['OFF', 'ROAD'],
  ['PLAY', 'DATE'], ['PLAY', 'TIME'], ['PLAY', 'BOOK'], ['SUN', 'BEAM'],
  ['SUN', 'BATH'], ['SUN', 'BLOCK'], ['SUN', 'DIAL'], ['SUN', 'DOWN'],
  ['SUN', 'GLASSES'], ['SUN', 'SCREEN'], ['SUN', 'SPOT'], ['SUN', 'STROKE'],
  ['SUN', 'TAN'], ['SUN', 'HAT'], ['SUN', 'DRESS'], ['SUN', 'ROOF'],
  ['SCREEN', 'SAVER'], ['SCREEN', 'SHOT'], ['SCREEN', 'TIME'], ['SCREEN', 'DOOR'],
  ['SCREEN', 'PRINT'], ['SHOT', 'GLASS'], ['SHOT', 'CLOCK'], ['CLOCK', 'WISE'],
  ['CLOCK', 'FACE'], ['CLOCK', 'RADIO'], ['RADIO', 'WAVE'], ['RADIO', 'STATION'],
  ['RADIO', 'SHOW'], ['SPOT', 'CHECK'], ['ROOF', 'TOP'],
  ['ROOF', 'RACK'], ['ROOF', 'LINE'], ['BLUE', 'BERRY'], ['BLUE', 'BIRD'],
  ['BLUE', 'JAY'], ['BLUE', 'GRASS'], ['BLUE', 'CHEESE'], ['BLUE', 'JEAN'],
  ['BLUE', 'MOON'], ['BLUE', 'WHALE'], ['JAY', 'BIRD'], ['BERRY', 'PICKER'],
  ['GRASS', 'LAND'], ['GRASS', 'HOPPER'], ['GRASS', 'ROOTS'], ['GRASS', 'SKIRT'],
  ['GREEN', 'LIGHT'], ['GREEN', 'BACK'], ['GREEN', 'BELT'], ['GREEN', 'THUMB'],
  ['GREEN', 'LAND'], ['GREEN', 'CARD'], ['GREEN', 'ROOM'], ['GREEN', 'TEA'],
  ['GREEN', 'BEAN'], ['THUMB', 'NAIL'], ['THUMB', 'TACK'], ['THUMB', 'PRINT'],
  ['THUMB', 'DRIVE'], ['TEA', 'CUP'], ['TEA', 'SPOON'], ['TEA', 'TIME'],
  ['TEA', 'PARTY'], ['TEA', 'BAG'], ['TEA', 'ROOM'], ['TEA', 'KETTLE'],
  ['KETTLE', 'CORN'], ['KETTLE', 'DRUM'], ['KETTLE', 'BALL'], ['RED', 'HEAD'],
  ['RED', 'WOOD'], ['RED', 'CARPET'], ['RED', 'HOT'], ['RED', 'EYE'],
  ['RED', 'TAPE'], ['RED', 'COAT'], ['NECK', 'LACE'], ['NECK', 'TIE'],
  ['NECK', 'LINE'], ['NECK', 'BRACE'], ['CARPET', 'RIDE'], ['CARPET', 'BAG'],
  ['TAPE', 'WORM'], ['TAPE', 'MEASURE'], ['TAPE', 'DECK'], ['DECK', 'HAND'],
  ['DECK', 'CHAIR'], ['MEASURE', 'UP'], ['SILVER', 'WARE'], ['SILVER', 'FISH'],
  ['SILVER', 'SMITH'], ['SILVER', 'SPOON'], ['SILVER', 'LINING'], ['SILVER', 'MEDAL'],
  ['GOLD', 'FISH'], ['GOLD', 'MINE'], ['GOLD', 'RUSH'], ['GOLD', 'MEDAL'],
  ['GOLD', 'SMITH'], ['GOLD', 'LEAF'], ['GOLD', 'DIGGER'], ['MINE', 'SHAFT'],
  ['MINE', 'FIELD'], ['MINE', 'SWEEPER'],  ['LEAF', 'BLOWER'],
  ['BEACH', 'TOWEL'], ['BEACH', 'BUM'], ['BEACH', 'WEAR'], ['TOWEL', 'RACK'],
  ['SAND', 'STORM'], ['SAND', 'PAPER'], ['SAND', 'CASTLE'], ['SAND', 'STONE'],
  ['SAND', 'BAG'], ['SAND', 'BAR'], ['SAND', 'MAN'], ['SAND', 'BLAST'],
  ['SAND', 'FLY'], ['SAND', 'DOLLAR'], ['BLAST', 'OFF'], ['DOLLAR', 'BILL'],
  ['DOLLAR', 'STORE'], ['DOLLAR', 'SIGN'], ['BILL', 'FOLD'], ['PAPER', 'CLIP'],
  ['PAPER', 'BOY'], ['PAPER', 'GIRL'], ['PAPER', 'PLATE'], ['PAPER', 'PLANE'],
  ['PAPER', 'TOWEL'], ['PLATE', 'GLASS'], ['CLIP', 'ART'], ['ART', 'CLASS'],
  ['ART', 'DEALER'], ['ART', 'GALLERY'], ['NEWS', 'PAPER'], ['NEWS', 'CAST'],
  ['NEWS', 'ROOM'], ['NEWS', 'LETTER'], ['NEWS', 'STAND'], ['NEWS', 'REEL'],
  ['NEWS', 'FLASH'], ['FLASH', 'BACK'], ['FLASH', 'CARD'], ['FLASH', 'FLOOD'],
  ['FLASH', 'POINT'], ['FLASH', 'BULB'], ['FLASH', 'DRIVE'], ['FLOOD', 'LIGHT'],
  ['FLOOD', 'PLAIN'], ['FLOOD', 'WATER'], ['LETTER', 'PRESS'], ['PRESS', 'BOX'],
  ['PRESS', 'ROOM'], ['EGG', 'PLANT'], ['EGG', 'SHELL'], ['EGG', 'ROLL'],
  ['EGG', 'NOG'], ['EGG', 'HEAD'], ['EGG', 'CARTON'], ['WHITE', 'BOARD'],
  ['WHITE', 'HOUSE'], ['WHITE', 'WATER'], ['WHITE', 'NOISE'], ['WHITE', 'BREAD'],
  ['WHITE', 'PAPER'], ['EASTER', 'EGG'], ['EASTER', 'BUNNY'], ['EASTER', 'BASKET'],
  ['BUNNY', 'HOP'], ['BUNNY', 'SLOPE'], ['HOP', 'SCOTCH'], ['GOOSE', 'EGG'],
  ['GOOSE', 'NECK'], ['GOOSE', 'BUMP'], ['WILD', 'FIRE'], ['WILD', 'LIFE'],
  ['WILD', 'GOOSE'], ['WILD', 'CARD'], ['SPACE', 'SHIP'], ['SPACE', 'CRAFT'],
  ['SPACE', 'SUIT'], ['SPACE', 'BAR'], ['SPACE', 'STATION'], ['SPACE', 'MAN'],
  ['SPACE', 'WALK'], ['BACK', 'SPACE'], ['BACK', 'SEAT'], ['BACK', 'HAND'],
  ['BACK', 'SIDE'], ['BACK', 'SLIDE'], ['BACK', 'PEDAL'], ['BACK', 'LOG'],
  ['BACK', 'DROP'], ['BACK', 'SPIN'], ['BACK', 'STROKE'], ['BACK', 'TRACK'],
  ['BACK', 'WASH'], ['BACK', 'WATER'], ['BACK', 'FLIP'], ['BACK', 'LIT'],
  ['BACK', 'BEAT'], ['BACK', 'PAIN'], ['FLIP', 'FLOP'], ['FLIP', 'CHART'],
  ['FLIP', 'PHONE'], ['CHART', 'TOPPER'], ['LOG', 'CABIN'], ['LOG', 'ROLL'],
  ['CABIN', 'FEVER'], ['CABIN', 'BOY'], ['FEVER', 'DREAM'], ['FEVER', 'PITCH'],
  ['PITCH', 'FORK'], ['PITCH', 'BLACK'], ['PAIN', 'KILLER'], ['KILLER', 'WHALE'],
  ['KILLER', 'BEE'], ['BEE', 'LINE'], ['BEE', 'KEEPER'], ['BEE', 'STING'],
  ['STING', 'RAY'], ['WHALE', 'BONE'], ['WHALE', 'WATCH'], ['SWEET', 'HEART'],
  ['SWEET', 'CORN'], ['SWEET', 'TOOTH'], ['SWEET', 'PEA'], ['SWEET', 'TALK'],
  ['PEA', 'COCK'], ['PEA', 'NUT'], ['PEA', 'POD'], ['PEA', 'SOUP'],
  ['SOUP', 'SPOON'], ['SOUP', 'BOWL'], ['SOUP', 'KITCHEN'],
  ['KITCHEN', 'SINK'], ['KITCHEN', 'TABLE'], ['KITCHEN', 'WARE'], ['SINK', 'HOLE'],
  ['SOAP', 'BOX'], ['SOAP', 'OPERA'], ['SOAP', 'STONE'], ['SOAP', 'DISH'],
  ['OPERA', 'HOUSE'], ['OPERA', 'SINGER'], ['OPERA', 'GLASSES'], ['DISH', 'WASHER'],
  ['DISH', 'PAN'], ['DISH', 'CLOTH'], ['DISH', 'TOWEL'], ['DISH', 'WATER'],
  ['HOME', 'BODY'], ['HOME', 'BOUND'], ['HOME', 'BREW'], ['HOME', 'COMING'],
  ['HOME', 'LAND'], ['HOME', 'MADE'], ['HOME', 'MAKER'], ['HOME', 'PAGE'],
  ['HOME', 'PLATE'], ['HOME', 'ROOM'], ['HOME', 'RUN'], ['HOME', 'SICK'],
  ['HOME', 'STRETCH'], ['HOME', 'TOWN'], ['HOME', 'TEAM'], ['HOME', 'BASE'],
  ['HOME', 'STEAD'], ['BODY', 'GUARD'], ['BODY', 'BUILDER'], ['BODY', 'SUIT'],
  ['BODY', 'WORK'], ['BODY', 'BAG'], ['BODY', 'SURF'], ['GUARD', 'RAIL'],
  ['GUARD', 'DOG'], ['GUARD', 'HOUSE'], ['RAIL', 'ROAD'], ['RAIL', 'CAR'],
  ['BREW', 'PUB'], ['BREW', 'MASTER'], ['TOWN', 'FOLK'], ['TOWN', 'CAR'],
  ['FOLK', 'LORE'], ['FOLK', 'MUSIC'], ['FOLK', 'SONG'], ['FOLK', 'TALE'],
  ['MAN', 'CAVE'], ['MAN', 'HUNT'], ['MAN', 'HANDLE'], ['MAN', 'MADE'],
  ['MADE', 'UP'], ['HAND', 'BRAKE'], ['HAND', 'HELD'], ['HAND', 'OFF'],
  ['HAND', 'SET'], ['HAND', 'SOME'], ['HAND', 'STAND'], ['HAND', 'SPRING'],
  ['HAND', 'PICK'], ['BRAKE', 'LIGHT'], ['BRAKE', 'PAD'], ['CAR', 'POOL'],
  ['CAR', 'PORT'], ['CAR', 'WASH'], ['CAR', 'SEAT'], ['CAR', 'ALARM'],
  ['CAR', 'FARE'], ['CAR', 'LOAD'], ['ALARM', 'CLOCK'], ['ALARM', 'BELL'],
  ['PORT', 'FOLIO'], ['SEAT', 'CUSHION'], ['CUSHION', 'COVER'], ['COVER', 'GIRL'],
  ['COVER', 'LETTER'], ['COVER', 'CHARGE'], ['COVER', 'STORY'], ['STORY', 'BOOK'],
  ['STORY', 'LINE'], ['STORY', 'TELLER'], ['STORY', 'BOARD'], ['STORY', 'TIME'],
  ['WATCH', 'BAND'], ['WATCH', 'MAKER'], ['BELL', 'JAR'], ['BELL', 'PEPPER'],
  ['BELL', 'FLOWER'], ['PEPPER', 'CORN'], ['PEPPER', 'MINT'], ['PEPPER', 'MILL'],
  ['MINT', 'JULEP'], ['MILL', 'POND'], ['MILL', 'WORK'], ['MINT', 'GREEN'],
  ['TENNIS', 'BALL'], ['TENNIS', 'SHOE'], ['TENNIS', 'ELBOW'], ['ELBOW', 'ROOM'],
  ['ELBOW', 'GREASE'], ['GREASE', 'MONKEY'], ['GREASE', 'PAINT'], ['GREASE', 'GUN'],
  ['MONKEY', 'BAR'], ['MONKEY', 'WRENCH'], ['MONKEY', 'BUSINESS'], ['MONKEY', 'SUIT'],
  ['BUSINESS', 'CARD'], ['BUSINESS', 'CLASS'], ['BUSINESS', 'LUNCH'], ['SHIP', 'SHAPE'],
  ['SHIP', 'BUILDER'], ['SHAPE', 'UP'], ['SHAPE', 'SHIFTER'], ['FOOT', 'GEAR'],
  ['FOOT', 'LIGHT'], ['FOOT', 'MAN'], ['FOOT', 'STOOL'], ['GEAR', 'BOX'],
  ['GEAR', 'SHIFT'], ['STOOL', 'PIGEON'], ['BAR', 'CODE'], ['BAR', 'STOOL'],
  ['BAR', 'MAID'], ['BAR', 'TAB'], ['CODE', 'NAME'], ['CODE', 'BREAKER'],
  ['CODE', 'WORD'], ['CODE', 'RED'], ['MAID', 'SERVICE'], ['SERVICE', 'STATION'],
  ['SERVICE', 'DOG'], ['STEP', 'BROTHER'], ['STEP', 'SISTER'], ['STEP', 'SON'],
  ['BROTHER', 'HOOD'], ['CHILD', 'HOOD'], ['CHILD', 'BIRTH'], ['CHILD', 'PROOF'],
  ['CHILD', 'CARE'], ['BIRTH', 'DAY'], ['BIRTH', 'MARK'],
  ['BIRTH', 'PLACE'], ['BIRTH', 'STONE'], ['BIRTH', 'RIGHT'], ['BIRTH', 'RATE'],
  ['STONE', 'WASH'], ['STONE', 'AGE'], ['STONE', 'COLD'], ['PROOF', 'READ'],
  ['READ', 'ONLY'], ['MOTHER', 'BOARD'], ['MOTHER', 'LAND'], ['MOTHER', 'SHIP'],
  ['MOTHER', 'TONGUE'], ['TONGUE', 'TIE'], ['TONGUE', 'TWISTER'],
  ['FATHER', 'HOOD'], ['FATHER', 'LAND'], ['RAIN', 'MAKER'], ['RAIN', 'WATER'],
  ['RAIN', 'DANCE'], ['SNOW', 'MOBILE'], ['SNOW', 'BIRD'], ['SNOW', 'BANK'],
  ['SNOW', 'SUIT'], ['SNOW', 'BLOWER'], ['MOBILE', 'HOME'], ['MOBILE', 'PHONE'],
  ['CHECK', 'MARK'], ['CHECK', 'UP'], ['LAND', 'LORD'], ['LAND', 'FILL'],
  ['LAND', 'MARK'], ['LAND', 'LADY'], ['LAND', 'SCAPE'], ['LAND', 'LINE'],
  ['LAND', 'LOCK'], ['LAND', 'MINE'], ['LAND', 'FALL'], ['MOON', 'BEAM'],
  ['MOON', 'LIT'], ['MOON', 'ROCK'], ['STAR', 'GAZER'], ['STAR', 'BOARD'],
  ['STAR', 'BURST'], ['STAR', 'CROSSED'], ['STAR', 'SHIP'], ['STAR', 'STRUCK'],
  ['PUNCH', 'BOWL'], ['PUNCH', 'CARD'], ['CANDY', 'CORN'], ['CANDY', 'APPLE'],
  ['CANDY', 'STORE'], ['APPLE', 'SAUCE'], ['APPLE', 'PIE'], ['APPLE', 'JACK'],
  ['APPLE', 'TREE'], ['APPLE', 'CIDER'], ['PIE', 'CHART'], ['PIE', 'CRUST'],
  ['PIE', 'HOLE'], ['PIE', 'PLATE'], ['TREE', 'TOP'], ['TREE', 'FROG'],
  ['TREE', 'LINE'], ['FROG', 'MAN'], ['FROG', 'LEG'], ['LEG', 'ROOM'],
  ['LEG', 'WORK'], ['CHAIN', 'GANG'], ['GANG', 'PLANK'], ['GANG', 'WAY'],
  ['CROSS', 'BAR'], ['CROSS', 'BREED'], ['CROSS', 'TOWN'], ['CROSS', 'COUNTRY'],
  ['CROSS', 'STITCH'], ['CROSS', 'WIND'], ['COUNTRY', 'CLUB'],
  ['COUNTRY', 'MUSIC'], ['COUNTRY', 'ROAD'], ['COUNTRY', 'MAN'], ['BLOCK', 'PARTY'],
  ['SMOKE', 'SIGNAL'], ['SMOKE', 'BOMB'], ['SIGNAL', 'FLARE'], ['FLARE', 'GUN'],
  ['FLARE', 'UP'], ['HONEY', 'BEE'], ['HONEY', 'COMB'], ['HONEY', 'POT'],
  ['BEAR', 'HUG'], ['BEAR', 'TRAP'], ['BEAR', 'CUB'], ['CUB', 'SCOUT'],
  ['TRAP', 'SHOOTING'], ['SHOOTING', 'RANGE'], ['RANGE', 'FINDER'], ['SKIN', 'CARE'],
  ['SKIN', 'TIGHT'], ['TIGHT', 'ROPE'], ['TIGHT', 'LIPPED'], ['TIGHT', 'WAD'],
  ['TIGHT', 'FIT'], ['ROPE', 'LADDER'], ['ROPE', 'SWING'], ['ROPE', 'BURN'],
  ['JUMP', 'ROPE'], ['JUMP', 'SUIT'], ['JUMP', 'START'], ['JUMP', 'SHOT'],
  ['DINNER', 'PARTY'], ['DINNER', 'TABLE'], ['DINNER', 'BELL'],
  ['DINNER', 'PLATE'], ['TV', 'DINNER'], ['CHRISTMAS', 'TREE'], ['CHRISTMAS', 'CAROL'],
  ['CHRISTMAS', 'CARD'], ['CHRISTMAS', 'LIGHT'], ['FINGER', 'FOOD'], ['FINGER', 'PAINT'],
  ['DOOR', 'STOP'], ['DOOR', 'FRAME'], ['DOOR', 'PRIZE'], ['DOOR', 'BUSTER'],
  ['DOOR', 'NAIL'], ['PRIZE', 'FIGHT'], ['PRIZE', 'MONEY'], ['MONEY', 'TREE'],
  ['MONEY', 'CLIP'], ['MONEY', 'ORDER'], ['ORDER', 'FORM'],
  ['LAUNDRY', 'LIST'], ['CANDLE', 'LIGHT'], ['CANDLE', 'WAX'],
  ['POLICE', 'STATION'], ['POLICE', 'DOG'], ['BOX', 'SPRING'], ['BOX', 'TOP'],
  ['BOX', 'SET'], ['MOVE', 'OUT'], ['DRESS', 'CODE'], ['DRESS', 'SHOE'],
  ['DRESS', 'REHEARSAL'], ['CLOSET', 'SPACE'], ['CLOSET', 'DOOR'], ['OIL', 'CAN'],
  ['OIL', 'PAINT'], ['OIL', 'SLICK'], ['OIL', 'FIELD'], ['OLIVE', 'OIL'],
  ['OLIVE', 'BRANCH'], ['BRANCH', 'OUT'], ['CAN', 'OPENER'], ['TRASH', 'CAN'],
  ['TRASH', 'TALK'], ['TRASH', 'BAG'], ['TIN', 'CAN'], ['TIN', 'FOIL'],
  ['TIN', 'MAN'], ['WHISTLE', 'BLOWER'], ['WHISTLE', 'STOP'], ['DOG', 'WHISTLE'],
  ['WOLF', 'WHISTLE'], ['WOLF', 'HOUND'], ['WOLF', 'MAN'], ['BULL', 'DOG'],
  ['BULL', 'FROG'], ['BULL', 'FIGHT'], ['BULL', 'HORN'], ['BULL', 'PEN'],
  ['BULL', 'DOZER'], ['BULL', 'WHIP'], ['PEN', 'LIGHT'], ['PIT', 'BULL'],
  ['PIT', 'STOP'], ['PIT', 'FALL'], ['ARM', 'PIT'], ['ARM', 'CHAIR'],
  ['ARM', 'BAND'], ['ARM', 'REST'], ['PEACH', 'PIT'], ['PEACH', 'TREE'],
  ['DRAGON', 'FRUIT'], ['QUEEN', 'SIZE'], ['KING', 'FISH'], ['KING', 'SIZE'],
  ['CRAB', 'APPLE'], ['CRAB', 'CAKE'], ['CRAB', 'GRASS'], ['KNEE', 'CAP'],
  ['KNEE', 'DEEP'], ['KNEE', 'PAD'], ['DEEP', 'FREEZE'], ['DEEP', 'SEA'],
  ['DEEP', 'SPACE'], ['DEEP', 'DISH'], ['FREEZE', 'FRAME'], ['FREEZE', 'TAG'],
  ['FREE', 'STYLE'], ['FREE', 'LANCE'], ['FREE', 'LOAD'], ['FREE', 'HAND'],
  ['FREE', 'WHEEL'], ['FREE', 'FALL'], ['FREE', 'BIRD'], ['HIGH', 'CHAIR'],
  ['HIGH', 'LAND'], ['HIGH', 'LIGHT'], ['HIGH', 'RISE'], ['HIGH', 'SCHOOL'],
  ['HIGH', 'TIDE'], ['HIGH', 'TOP'], ['HIGH', 'NOON'], ['HIGH', 'BALL'],
  ['TIDE', 'POOL'], ['TIDE', 'WATER'], ['NOON', 'TIME'], ['SOFT', 'BALL'],
  ['SOFT', 'WARE'], ['SOFT', 'DRINK'], ['SOFT', 'SHELL'], ['HARD', 'WARE'],
  ['HARD', 'WOOD'], ['HARD', 'BALL'], ['HARD', 'DRIVE'], ['HARD', 'SHIP'],
  ['HARD', 'COVER'], ['HARD', 'HAT'], ['HARD', 'BACK'], ['MIX', 'TAPE'],
  ['MIX', 'UP'], ['SPEED', 'WAY'], ['SPEED', 'BUMP'], ['SPEED', 'DIAL'],
  ['SPEED', 'DATE'], ['DIAL', 'TONE'], ['TRAFFIC', 'CONE'], ['TRAFFIC', 'STOP'],
  ['CONE', 'HEAD'], ['BUMP', 'UP'], ['ICE', 'BERG'], ['ICE', 'CUBE'],
  ['ICE', 'CREAM'], ['ICE', 'FISHING'], ['ICE', 'SKATE'], ['CREAM', 'PUFF'],
  ['CREAM', 'CHEESE'], ['CREAM', 'PIE'], ['CREAM', 'SODA'], ['PUFF', 'PASTRY'],
  ['PUFF', 'BALL'], ['SKATE', 'PARK'], ['SODA', 'WATER'], ['SODA', 'FOUNTAIN'],
  ['SODA', 'CAN'], ['FOUNTAIN', 'PEN'], ['JELLY', 'FISH'], ['JELLY', 'BEAN'],
  ['JELLY', 'ROLL'], ['FISH', 'CAKE'], ['FISH', 'TANK'], ['FISH', 'STICK'],
  ['FISH', 'BONE'], ['FISH', 'FRY'], ['FISH', 'FOOD'], ['FISH', 'TAIL'],
  ['TANK', 'TOP'], ['TAIL', 'BONE'], ['TAIL', 'GATER'], ['TAIL', 'LIGHT'],
  ['TAIL', 'SPIN'], ['TAIL', 'PIPE'], ['TAIL', 'COAT'], ['THINK', 'TANK'],
  ['VIDEO', 'CALL'], ['VIDEO', 'TAPE'], ['QUICK', 'SAND'], ['QUICK', 'SILVER'],
  ['QUICK', 'STEP'], ['QUICK', 'FIX'], ['SLOW', 'POKE'], ['SLOW', 'DOWN'],
  ['SLOW', 'COOK'], ['SLOW', 'MOTION'], ['COOK', 'OUT'], ['COOK', 'WARE'],
  ['COOK', 'TOP'], ['MOTION', 'PICTURE'], ['PICTURE', 'BOOK'],
  ['PICTURE', 'PERFECT'], ['PICTURE', 'DAY'],
  ['SHOE', 'SHINE'],

  // Fifth batch, 2026-12-02. Puzzles now run to 2028-03-31 and the user
  // flagged the vocabulary as stale, so this batch is mostly brand-new
  // words (barn, chess, lobster, pumpkin, thunder...), each given links
  // in and out so it can sit mid-chain, not just start or end one.
  ['ANCHOR', 'MAN'], ['ANT', 'EATER'], ['APE', 'MAN'], ['APRON', 'STRING'],
  ['ARCH', 'ENEMY'], ['ARCH', 'RIVAL'], ['ARCH', 'WAY'], ['ARROW', 'HEAD'],
  ['ARROW', 'ROOT'], ['AXE', 'HEAD'], ['AXE', 'MAN'], ['BAKE', 'SALE'],
  ['BAKE', 'HOUSE'], ['BALLOT', 'BOX'], ['BANANA', 'SPLIT'], ['BANANA', 'BREAD'],
  ['BANANA', 'PEEL'], ['BANANA', 'BOAT'], ['BANANA', 'REPUBLIC'], ['SPLIT', 'SECOND'],
  ['SPLIT', 'LEVEL'], ['SPLIT', 'END'], ['BARN', 'YARD'], ['BARN', 'DOOR'],
  ['BARN', 'DANCE'], ['BARN', 'OWL'], ['BARN', 'STORM'],   ['BATTLE', 'SHIP'], ['BATTLE', 'FIELD'], ['BATTLE', 'AXE'], ['BATTLE', 'CRY'],
  ['BEACON', 'LIGHT'], ['BIRCH', 'BARK'], ['BIRCH', 'WOOD'],
  ['BARK', 'BEETLE'], ['BISCUIT', 'TIN'], ['BLANKET', 'STATEMENT'], ['BLANKET', 'FORT'],
  ['FORT', 'KNOX'], ['BLUE', 'STREAK'], ['BLUE', 'FIN'], ['BLUE', 'TOOTH'],
  ['BLUE', 'RIBBON'], ['BLUE', 'CHIP'], ['BLUE', 'NOTE'], ['CHIP', 'SHOT'],
  ['CHIP', 'BOARD'], ['CHIP', 'MUNK'], ['BOARDING', 'PASS'], ['BOARDING', 'SCHOOL'],
  ['BOARDING', 'HOUSE'], ['BOOT', 'CAMP'], ['BOOT', 'STRAP'], ['BOOT', 'LACE'],
  ['BOOT', 'LEG'], ['BOOT', 'JACK'], ['CAMP', 'COUNSELOR'], ['BOTTLE', 'NECK'],
  ['BOTTLE', 'CAP'], ['BOTTLE', 'OPENER'], ['BOTTLE', 'ROCKET'], ['BOTTLE', 'FED'],
  ['CAP', 'STONE'], ['BOWLING', 'ALLEY'], ['BOWLING', 'BALL'], ['BOWLING', 'PIN'],
  ['BOWLING', 'LANE'], ['BOWLING', 'SHOE'], ['ALLEY', 'CAT'], ['ALLEY', 'WAY'],
  ['ALLEY', 'OOP'], ['LANE', 'CHANGE'], ['BRASS', 'KNUCKLE'], ['BRASS', 'BAND'],
  ['BRASS', 'RING'], ['BREAD', 'STICK'], ['BRICK', 'LAYER'], ['BRICK', 'WALL'],
  ['BRICK', 'WORK'], ['BRICK', 'YARD'], ['BRICK', 'HOUSE'], ['BRICK', 'ROAD'],
  ['BRIDE', 'GROOM'], ['BUCKET', 'LIST'], ['BUCKET', 'HAT'], ['BUCKET', 'SEAT'],
  ['BUCKET', 'LOAD'], ['BUFFALO', 'WING'], ['BUFFALO', 'NICKEL'],   ['BUNK', 'HOUSE'], ['BUNK', 'MATE'], ['BURGER', 'JOINT'], ['BUSH', 'WHACK'],
  ['BUSH', 'FIRE'], ['BUSH', 'BABY'], ['BUTTERFLY', 'KNIFE'], ['BUTTERFLY', 'NET'],
  ['BUTTERFLY', 'STROKE'], ['BUTTERFLY', 'EFFECT'], ['BUTTERFLY', 'KISS'], ['CANDLE', 'POWER'],
  ['CANOE', 'TRIP'], ['CANOE', 'PADDLE'], ['PADDLE', 'BOARD'], ['PADDLE', 'BOAT'],
  ['PADDLE', 'BALL'], ['PADDLE', 'WHEEL'], ['CARROT', 'CAKE'], ['CARROT', 'TOP'],
  ['CARROT', 'STICK'], ['CASTLE', 'WALL'], ['CASTLE', 'GATE'], ['CASTLE', 'KEEP'],
  ['KEEP', 'SAKE'], ['CATTLE', 'DRIVE'], ['CATTLE', 'RANCH'], ['CATTLE', 'CALL'],
  ['CATTLE', 'GUARD'], ['CATTLE', 'PROD'], ['RANCH', 'HAND'], ['RANCH', 'HOUSE'],
  ['RANCH', 'DRESSING'], ['CHALK', 'LINE'], ['CHALK', 'DUST'], ['CHALK', 'TALK'],
  ['CHAMPAGNE', 'GLASS'], ['CHAMPAGNE', 'TOAST'], ['CHAMPAGNE', 'FLUTE'], ['TOAST', 'MASTER'],
  ['CHARCOAL', 'GRILL'], ['CHARCOAL', 'SKETCH'], ['GRILL', 'MASTER'], ['GRILL', 'MARK'],
  ['CHERRY', 'PICK'], ['CHERRY', 'BOMB'], ['CHERRY', 'BLOSSOM'], ['CHERRY', 'TOMATO'],
  ['CHERRY', 'PIE'], ['CHESS', 'BOARD'], ['CHESS', 'PIECE'], ['CHESS', 'MATCH'],
  ['CHESS', 'CLUB'], ['CHESS', 'MASTER'], ['CHICKEN', 'WING'], ['CHICKEN', 'SOUP'],
  ['CHICKEN', 'COOP'], ['CHICKEN', 'FEED'], ['CHICKEN', 'POX'], ['CHICKEN', 'NUGGET'],
  ['CHICKEN', 'SCRATCH'], ['SCRATCH', 'PAD'], ['SCRATCH', 'CARD'],
  ['SCRATCH', 'PAPER'], ['CHIMNEY', 'SWEEP'], ['CHIMNEY', 'STACK'], ['CHIMNEY', 'POT'],
  ['SWEEP', 'STAKE'], ['CIRCUS', 'TENT'], ['CIRCUS', 'ACT'], ['TENT', 'POLE'],
  ['TENT', 'PEG'], ['TENT', 'CITY'], ['PEG', 'BOARD'], ['PEG', 'LEG'],
  ['CLAM', 'SHELL'], ['CLAM', 'BAKE'], ['CLAM', 'CHOWDER'], ['CLIFF', 'HANGER'],
  ['CLIFF', 'SIDE'], ['CLIFF', 'EDGE'], ['CLIFF', 'DIVER'], ['CLIFF', 'JUMP'],
  ['COAL', 'MINE'], ['COAL', 'MINER'], ['COAL', 'BIN'], ['COAL', 'DUST'],
  ['COCONUT', 'OIL'], ['COCONUT', 'MILK'], ['COCONUT', 'SHELL'], ['COCONUT', 'TREE'],
  ['COCONUT', 'WATER'], ['COFFEE', 'TABLE'], ['COFFEE', 'BREAK'], ['COFFEE', 'SHOP'],
  ['COFFEE', 'HOUSE'], ['COFFEE', 'CUP'], ['COFFEE', 'BEAN'], ['COFFEE', 'MUG'],
  ['COFFEE', 'CAKE'], ['COFFEE', 'POT'], ['COFFEE', 'GROUND'], ['MUG', 'SHOT'],
  ['COMIC', 'BOOK'], ['COMIC', 'STRIP'], ['COMIC', 'RELIEF'], ['STRIP', 'MALL'],
  ['STRIP', 'MINE'], ['STRIP', 'SEARCH'], ['MALL', 'RAT'], ['MALL', 'WALK'],
  ['MALL', 'COP'], ['COP', 'OUT'], ['COTTON', 'CANDY'], ['COTTON', 'BALL'],
  ['COTTON', 'SWAB'], ['COTTON', 'TAIL'], ['COTTON', 'MOUTH'], ['COTTON', 'WOOL'],
  ['CANDY', 'STRIPE'], ['CROSSWORD', 'PUZZLE'], ['CROWN', 'JEWEL'], ['CROWN', 'MOLDING'],
  ['DAISY', 'CHAIN'], ['DIAMOND', 'BACK'], ['DIAMOND', 'RING'], ['DIAMOND', 'HEAD'],
  ['DICE', 'ROLL'], ['DICE', 'GAME'], ['DOUBLE', 'CHECK'], ['DOUBLE', 'DECKER'],
  ['DOUBLE', 'TAKE'], ['DOUBLE', 'DUTCH'], ['DOUBLE', 'CROSS'], ['DOUBLE', 'AGENT'],
  ['DOUBLE', 'HEADER'], ['TAKE', 'OUT'], ['TAKE', 'OFF'],
  ['TAKE', 'AWAY'], ['TAKE', 'OVER'], ['TAKE', 'DOWN'], ['DRAGON', 'SLAYER'],
  ['DRAGON', 'BOAT'], ['DUCK', 'BILL'], ['DUCK', 'TAIL'], ['DUCK', 'WALK'],
  ['DUCK', 'POND'], ['DUCK', 'BOAT'], ['DUCK', 'LING'], ['DUNE', 'BUGGY'],
  ['BUGGY', 'WHIP'], ['EARTH', 'QUAKE'], ['EARTH', 'WORM'], ['EARTH', 'BOUND'],
  ['EARTH', 'LING'], ['ECHO', 'CHAMBER'], ['ECHO', 'LOCATION'], ['ELEPHANT', 'TRUNK'],
  ['ELEPHANT', 'SEAL'], ['ELEPHANT', 'EAR'], ['ELEPHANT', 'GUN'], ['TRUNK', 'SHOW'],
  ['TRUNK', 'LINE'], ['ENGINE', 'ROOM'], ['ENGINE', 'BLOCK'], ['EVER', 'GREEN'],
  ['EVER', 'GLADE'], ['EVER', 'MORE'], ['EVER', 'LASTING'], ['FEATHER', 'WEIGHT'],
  ['FEATHER', 'DUSTER'], ['FEATHER', 'BED'], ['FEATHER', 'BRAIN'], ['FERRY', 'BOAT'],
  ['FERRY', 'TERMINAL'], ['FERRIS', 'WHEEL'], ['FIREPLACE', 'POKER'], ['POKER', 'FACE'],
  ['POKER', 'CHIP'], ['POKER', 'NIGHT'], ['POKER', 'TABLE'], ['FLAG', 'POLE'],
  ['FLAG', 'POST'], ['FLAG', 'STONE'], ['FLAG', 'STAFF'], ['STAFF', 'ROOM'],
  ['STAFF', 'SERGEANT'], ['FLASH', 'MOB'], ['MOB', 'BOSS'], ['BOSS', 'MAN'],
  ['FLOUR', 'SACK'], ['FLOUR', 'MILL'], ['SACK', 'RACE'], ['SACK', 'LUNCH'],
  ['SACK', 'CLOTH'], ['FORTUNE', 'COOKIE'], ['FORTUNE', 'TELLER'], ['FORTUNE', 'HUNTER'],
  ['COOKIE', 'CUTTER'], ['COOKIE', 'JAR'], ['COOKIE', 'SHEET'], ['COOKIE', 'DOUGH'],
  ['JAR', 'HEAD'], ['DOUGH', 'NUT'], ['DOUGH', 'BOY'], ['FOX', 'GLOVE'],
  ['FOX', 'HOUND'], ['FOX', 'TROT'], ['FOX', 'TAIL'], ['FROST', 'LINE'],
  ['FROST', 'BOUND'], ['FUDGE', 'SUNDAE'], ['FUDGE', 'BROWNIE'], ['GHOST', 'TOWN'],
  ['GHOST', 'WRITER'], ['GHOST', 'STORY'], ['GHOST', 'HUNTER'], ['GHOST', 'SHIP'],
  ['GINGER', 'BREAD'], ['GINGER', 'SNAP'], ['GINGER', 'ALE'], ['GINGER', 'ROOT'],
  ['GOLF', 'BALL'], ['GOLF', 'CART'], ['GOLF', 'TEE'], ['GOLF', 'BAG'],
  ['GOLF', 'SWING'], ['CART', 'WHEEL'], ['TEE', 'SHIRT'], ['TEE', 'TIME'],
  ['TEE', 'BALL'], ['SHIRT', 'SLEEVE'], ['SHIRT', 'TAIL'], ['SHIRT', 'FRONT'],
  ['SLEEVE', 'LESS'], ['GRAPE', 'VINE'], ['GRAPE', 'FRUIT'], ['GRAPE', 'JUICE'],
  ['GRAPE', 'SEED'], ['GRAVY', 'BOAT'], ['GRAVY', 'TRAIN'], ['GUITAR', 'PICK'],
  ['GUITAR', 'STRING'], ['GUITAR', 'SOLO'], ['GUITAR', 'CASE'], ['GUITAR', 'STRAP'],
  ['SOLO', 'FLIGHT'], ['FLIGHT', 'DECK'], ['FLIGHT', 'PATH'], ['FLIGHT', 'PLAN'],
  ['FLIGHT', 'ATTENDANT'], ['GYM', 'CLASS'], ['GYM', 'SHOE'], ['GYM', 'BAG'],
  ['GYM', 'RAT'], ['HAIL', 'STORM'], ['HAIL', 'STONE'], ['HAIL', 'MARY'],
  ['HAM', 'STRING'], ['HARBOR', 'MASTER'], ['HARBOR', 'FRONT'], ['HARBOR', 'SEAL'],
  ['HAZEL', 'NUT'], ['HEAT', 'WAVE'], ['HEAT', 'SHIELD'], ['HEAT', 'LAMP'],
  ['HOCKEY', 'PUCK'], ['HOCKEY', 'RINK'], ['HOCKEY', 'MOM'], ['PUCK', 'DROP'],
  ['IVORY', 'TOWER'], ['JELLY', 'DONUT'], ['DONUT', 'HOLE'], ['DONUT', 'SHOP'],
  ['JOY', 'RIDE'], ['JOY', 'STICK'], ['STICK', 'SHIFT'], ['STICK', 'MAN'],
  ['KANGAROO', 'COURT'], ['COURT', 'SHIP'], ['COURT', 'JESTER'], ['COURT', 'CASE'],
  ['KAYAK', 'PADDLE'], ['KEG', 'STAND'], ['KEG', 'PARTY'], ['KID', 'NAP'],
  ['KID', 'GLOVE'], ['NAP', 'TIME'], ['KITE', 'SURF'], ['KITE', 'STRING'],
  ['LAMB', 'CHOP'], ['LAMB', 'SKIN'], ['CHOP', 'SHOP'], ['CHOP', 'SUEY'],
  ['LEMON', 'GRASS'], ['LEMON', 'DROP'], ['LEMON', 'ADE'], ['LEMON', 'TREE'],
  ['LEMON', 'ZEST'], ['LEMON', 'SQUEEZER'], ['GRASS', 'FIRE'], ['GRASS', 'CUTTER'],
  ['LIBRARY', 'CARD'], ['LIBRARY', 'BOOK'], ['LIGHTNING', 'ROD'], ['LIGHTNING', 'BOLT'],
  ['LIGHTNING', 'BUG'], ['LIGHTNING', 'STRIKE'], ['LOBSTER', 'TRAP'], ['LOBSTER', 'POT'],
  ['LOBSTER', 'TAIL'], ['LOBSTER', 'ROLL'], ['LOBSTER', 'CLAW'], ['LUNAR', 'MODULE'],
  ['LUNAR', 'ECLIPSE'], ['MAGIC', 'WAND'], ['MAGIC', 'CARPET'], ['MAGIC', 'MARKER'],
  ['MAGIC', 'TRICK'], ['MAGIC', 'HOUR'], ['MAPLE', 'SYRUP'], ['MAPLE', 'LEAF'],
  ['MAPLE', 'TREE'], ['MARSH', 'MALLOW'], ['MARSH', 'LAND'], ['MARBLE', 'CAKE'],
  ['MATCH', 'BOOK'], ['MATCH', 'UP'], ['METEOR', 'SHOWER'], ['METEOR', 'STRIKE'],
  ['MICRO', 'WAVE'], ['MICRO', 'PHONE'], ['MICRO', 'CHIP'], ['MICRO', 'SCOPE'],
  ['MIRROR', 'BALL'], ['MIRROR', 'IMAGE'], ['MOLE', 'HILL'], ['MOLE', 'SKIN'],
  ['MONK', 'FISH'], ['MOOSE', 'HEAD'], ['MOTOR', 'CYCLE'], ['MOTOR', 'HOME'],
  ['MOTOR', 'BOAT'], ['MOTOR', 'MOUTH'], ['MOTOR', 'CADE'], ['CYCLE', 'PATH'],
  ['MUD', 'PIE'], ['MUD', 'ROOM'], ['MUD', 'BATH'], ['MUD', 'FLAP'],
  ['MUD', 'PUPPY'], ['MUFFIN', 'TOP'], ['MUFFIN', 'TIN'], ['MUSHROOM', 'CLOUD'],
  ['MUSHROOM', 'CAP'], ['NEST', 'EGG'], ['NIGHT', 'CRAWLER'], ['NIGHT', 'GOWN'],
  ['NOODLE', 'SOUP'], ['NOODLE', 'BOWL'], ['OAK', 'TREE'], ['OAK', 'BARREL'],
  ['OCEAN', 'VIEW'], ['OCEAN', 'LINER'], ['OYSTER', 'BED'], ['OYSTER', 'SHELL'],
  ['OYSTER', 'CRACKER'], ['PADDY', 'WAGON'], ['PANCAKE', 'MIX'], ['PANCAKE', 'BATTER'],
  ['PARACHUTE', 'PANTS'], ['PARK', 'BENCH'], ['PARK', 'RANGER'], ['BENCH', 'PRESS'],
  ['BENCH', 'WARMER'], ['PEANUT', 'BUTTER'], ['PEANUT', 'GALLERY'], ['PEANUT', 'BRITTLE'],
  ['PEANUT', 'SHELL'], ['BUTTER', 'SCOTCH'], ['BUTTER', 'CREAM'], ['PENCIL', 'CASE'],
  ['PENCIL', 'PUSHER'], ['PENCIL', 'SKETCH'], ['PENCIL', 'SKIRT'], ['PENCIL', 'SHARPENER'],
  ['PENNY', 'LOAFER'], ['PENNY', 'PINCHER'], ['PENNY', 'WHISTLE'], ['PHOTO', 'BOOTH'],
  ['PHOTO', 'BOMB'], ['PHOTO', 'FINISH'], ['PHOTO', 'OP'], ['PHOTO', 'SHOOT'],
  ['PICNIC', 'TABLE'], ['PICNIC', 'BASKET'], ['PICNIC', 'BLANKET'], ['PIG', 'TAIL'],
  ['PIG', 'PEN'], ['PIG', 'SKIN'], ['PIG', 'STY'], ['PILLOW', 'CASE'],
  ['PILLOW', 'TALK'], ['PILLOW', 'FIGHT'], ['PILLOW', 'FORT'], ['PINE', 'CONE'],
  ['PINE', 'APPLE'], ['PINE', 'TREE'], ['PINE', 'NEEDLE'], ['NEEDLE', 'POINT'],
  ['NEEDLE', 'WORK'], ['NEEDLE', 'NOSE'], ['PIRATE', 'SHIP'], ['PIRATE', 'RADIO'],
  ['PIZZA', 'CUTTER'], ['PIZZA', 'PARTY'], ['PIZZA', 'BOX'], ['PIZZA', 'OVEN'],
  ['PIZZA', 'CRUST'], ['OVEN', 'MITT'], ['PLASTER', 'CAST'], ['PLASTER', 'BOARD'],
  ['PLUM', 'TREE'], ['PLUM', 'JOB'], ['POLKA', 'DOT'], ['POPPY', 'SEED'],
  ['POPPY', 'FIELD'], ['PORCH', 'LIGHT'], ['PORCH', 'SWING'], ['POTATO', 'CHIP'],
  ['POTATO', 'SALAD'], ['POTATO', 'PEEL'], ['POTATO', 'SKIN'], ['POTATO', 'BUG'],
  ['PEEL', 'OFF'], ['PRETZEL', 'STICK'], ['PRETZEL', 'BAG'], ['PUMPKIN', 'PIE'],
  ['PUMPKIN', 'PATCH'], ['PUMPKIN', 'SEED'], ['PUMPKIN', 'SPICE'], ['PUMPKIN', 'HEAD'],
  ['PUPPY', 'LOVE'], ['PUPPY', 'DOG'], ['PUPPY', 'FAT'], ['QUARTER', 'BACK'],
  ['QUARTER', 'MASTER'], ['QUARTER', 'DECK'], ['QUARTER', 'FINAL'], ['RACCOON', 'SKIN'],
  ['RAINBOW', 'TROUT'], ['RAINBOW', 'BRIDGE'], ['TROUT', 'STREAM'], ['RAZOR', 'BLADE'],
  ['RAZOR', 'BURN'], ['RAZOR', 'WIRE'], ['RAZOR', 'CLAM'], ['RECORD', 'PLAYER'],
  ['RECORD', 'BREAKER'], ['RECORD', 'LABEL'], ['RECORD', 'STORE'], ['RECORD', 'HOLDER'],
  ['LABEL', 'MAKER'], ['REEF', 'SHARK'], ['REEF', 'KNOT'], ['RICE', 'CAKE'],
  ['RICE', 'PAPER'], ['RICE', 'COOKER'], ['RICE', 'PUDDING'], ['RICE', 'FIELD'],
  ['PUDDING', 'CUP'], ['RIP', 'TIDE'], ['RIP', 'CORD'], ['RIP', 'OFF'],
  ['RIP', 'SAW'], ['ROBOT', 'ARM'], ['ROCKET', 'SCIENCE'], ['ROCKET', 'FUEL'],
  ['ROCKET', 'LAUNCHER'], ['ROLLER', 'COASTER'], ['ROLLER', 'SKATE'], ['ROLLER', 'BLADE'],
  ['ROLLER', 'DERBY'], ['ROSE', 'BUD'], ['ROSE', 'BUSH'], ['ROSE', 'GARDEN'],
  ['ROSE', 'WATER'], ['ROSE', 'WOOD'], ['RUBBER', 'BAND'], ['RUBBER', 'DUCK'],
  ['RUBBER', 'STAMP'], ['RUBBER', 'BOOT'], ['SADDLE', 'BAG'], ['SADDLE', 'HORN'],
  ['SADDLE', 'SORE'], ['SAFETY', 'PIN'], ['SAFETY', 'NET'], ['SAFETY', 'BELT'],
  ['SAFETY', 'GLASS'], ['SAFETY', 'VALVE'], ['SAIL', 'FISH'], ['SAIL', 'CLOTH'],
  ['SALMON', 'PINK'], ['SCARE', 'CROW'], ['SCRAP', 'BOOK'], ['SCRAP', 'YARD'],
  ['SCRAP', 'HEAP'], ['SCRAP', 'METAL'], ['SEAL', 'SKIN'], ['SHEEP', 'DOG'],
  ['SHEEP', 'SKIN'], ['SHEEP', 'SHEARER'], ['SILK', 'WORM'], ['SILK', 'ROAD'],
  ['SILK', 'SCREEN'], ['SKY', 'LINE'], ['SKY', 'LIGHT'], ['SKY', 'DIVER'],
  ['SKY', 'SCRAPER'], ['SKY', 'ROCKET'], ['SKY', 'LARK'], ['SKY', 'WALK'],
  ['SKY', 'BOX'], ['LARK', 'SPUR'], ['SLEDGE', 'HAMMER'], ['SLEEPING', 'BAG'],
  ['SLEEPING', 'BEAUTY'], ['SLEEPING', 'PILL'], ['SLEEPING', 'CAR'], ['SLIME', 'BALL'],
  ['SLUSH', 'FUND'], ['FUND', 'RAISER'], ['SMART', 'PHONE'], ['SMART', 'WATCH'],
  ['SMART', 'BOMB'], ['SNOW', 'GLOBE'], ['SNOW', 'CONE'], ['SNOW', 'ANGEL'],
  ['SNOW', 'BLIND'], ['SNOW', 'CAP'], ['SNOW', 'DAY'], ['SNOW', 'FORT'],
  ['GLOBE', 'TROTTER'], ['SOAP', 'SUDS'], ['SOLAR', 'PANEL'], ['SOLAR', 'SYSTEM'],
  ['SOLAR', 'FLARE'], ['SOLAR', 'POWER'], ['PANEL', 'TRUCK'], ['SPAGHETTI', 'STRAP'],
  ['SPAGHETTI', 'WESTERN'], ['WESTERN', 'FRONT'], ['SPARK', 'PLUG'],   ['SPIDER', 'MONKEY'], ['SPRINKLER', 'SYSTEM'], ['STAGE', 'HAND'], ['STAGE', 'FRIGHT'],
  ['STAGE', 'DOOR'], ['STAGE', 'NAME'], ['STEAM', 'BOAT'], ['STEAM', 'ROLLER'],
  ['STEAM', 'SHIP'], ['STEAM', 'ENGINE'], ['STEAM', 'ROOM'], ['STEAM', 'PUNK'],
  ['STRAW', 'BERRY'], ['STRAW', 'HAT'], ['STRAW', 'MAN'], ['STRAW', 'POLL'],
  ['STRAWBERRY', 'BLONDE'], ['SUBWAY', 'STATION'], ['SUBWAY', 'CAR'], ['SUBWAY', 'TRAIN'],
  ['SUGAR', 'PLUM'], ['SUGAR', 'LOAF'], ['SUMMER', 'CAMP'], ['SUMMER', 'HOUSE'],
  ['SUMMER', 'SCHOOL'], ['SUPPER', 'CLUB'], ['SUPPER', 'TIME'], ['SWAN', 'DIVE'],
  ['SWAN', 'SONG'], ['SWEAT', 'SHIRT'], ['SWEAT', 'BAND'], ['SWEAT', 'SHOP'],
  ['SWEAT', 'PANTS'], ['SWIM', 'SUIT'], ['SWIM', 'CAP'], ['SWIM', 'TRUNK'],
  ['SWIM', 'MEET'], ['SWORD', 'FIGHT'], ['SWORD', 'PLAY'], ['SWORD', 'SMITH'],
  ['TABLE', 'LAND'], ['TAFFY', 'PULL'], ['TAR', 'PIT'], ['TAR', 'PAPER'],
  ['TAR', 'HEEL'], ['TAXI', 'STAND'], ['TAXI', 'DRIVER'], ['THREAD', 'BARE'],
  ['THUNDER', 'STORM'], ['THUNDER', 'BOLT'], ['THUNDER', 'CLAP'], ['THUNDER', 'CLOUD'],
  ['THUNDER', 'STRUCK'], ['TIGER', 'LILY'], ['TIGER', 'SHARK'], ['TIGER', 'STRIPE'],
  ['TIMBER', 'LINE'], ['TIMBER', 'WOLF'], ['TIMBER', 'LAND'], ['TOAD', 'STOOL'],
  ['TOAST', 'RACK'], ['TOFFEE', 'APPLE'], ['TOMATO', 'SAUCE'], ['TOMATO', 'PASTE'],
  ['TOMATO', 'SOUP'], ['TOMATO', 'JUICE'], ['TORCH', 'LIGHT'], ['TORCH', 'BEARER'],
  ['TORCH', 'SONG'], ['TOUCH', 'DOWN'], ['TOUCH', 'STONE'], ['TOUCH', 'SCREEN'],
  ['TOUCH', 'PAD'], ['TOUCH', 'LINE'], ['TOY', 'BOX'], ['TOY', 'STORE'],
  ['TOY', 'SOLDIER'], ['TOY', 'POODLE'], ['SOLDIER', 'ANT'], ['TRACTOR', 'TRAILER'],
  ['TRACTOR', 'BEAM'], ['TRACTOR', 'PULL'], ['TRAILER', 'PARK'], ['TRAILER', 'HITCH'],
  ['HITCH', 'HIKE'], ['TREASURE', 'CHEST'], ['TREASURE', 'HUNT'], ['TREASURE', 'MAP'],
  ['TREASURE', 'TROVE'], ['CHEST', 'NUT'], ['CHEST', 'PLATE'], ['TROPHY', 'CASE'],
  ['TROPHY', 'WIFE'], ['TROPHY', 'ROOM'], ['TUNA', 'FISH'], ['TUNA', 'SALAD'],
  ['TUNA', 'MELT'], ['TUNA', 'CAN'], ['TURKEY', 'LEG'], ['TURKEY', 'TROT'],
  ['TURKEY', 'BASTER'], ['TURKEY', 'NECK'], ['TURTLE', 'NECK'], ['TURTLE', 'DOVE'],
  ['TURTLE', 'SHELL'], ['UMBRELLA', 'STAND'], ['UMBRELLA', 'STROLLER'], ['VALLEY', 'GIRL'],
  ['VELVET', 'ROPE'], ['VIOLIN', 'CASE'], ['VIOLIN', 'STRING'], ['VOLLEY', 'BALL'],
  ['WAFFLE', 'CONE'], ['WAFFLE', 'FRY'], ['WALNUT', 'SHELL'], ['WAR', 'ZONE'],
  ['WAR', 'TIME'], ['WAR', 'HORSE'], ['WAR', 'CRY'], ['WATER', 'BOTTLE'],
  ['WATER', 'BALLOON'], ['WATER', 'PARK'], ['WATER', 'MILL'], ['WATER', 'GUN'],
  ['WATER', 'PIPE'], ['BALLOON', 'ANIMAL'], ['WEATHER', 'VANE'], ['WEATHER', 'PROOF'],
  ['WEATHER', 'STRIP'], ['WEATHER', 'BEATEN'], ['WEDDING', 'CAKE'], ['WEDDING', 'RING'],
  ['WEDDING', 'DRESS'], ['WEDDING', 'BAND'], ['WEDDING', 'PARTY'], ['WEDDING', 'BELL'],
  ['WHEAT', 'FIELD'], ['WHEAT', 'GERM'], ['WHEAT', 'GRASS'], ['WHIRL', 'POOL'],
  ['WHIRL', 'WIND'], ['WILLOW', 'TREE'], ['WINDOW', 'SILL'], ['WINDOW', 'PANE'],
  ['WINDOW', 'BOX'], ['WINDOW', 'SEAT'], ['WINDOW', 'SHOP'], ['WINDOW', 'SHADE'],
  ['WINE', 'GLASS'], ['WINE', 'CELLAR'], ['WINE', 'TASTING'], ['WINE', 'BOTTLE'],
  ['WINE', 'RACK'], ['CELLAR', 'DOOR'], ['WINTER', 'COAT'], ['WINTER', 'GREEN'],
  ['WINTER', 'WONDERLAND'], ['WISH', 'BONE'], ['WISH', 'LIST'], ['WITCH', 'CRAFT'],
  ['WITCH', 'HUNT'], ['WITCH', 'DOCTOR'], ['WOLF', 'SPIDER'], ['WOOD', 'WORK'],
  ['YELLOW', 'JACKET'], ['YELLOW', 'STONE'], ['YELLOW', 'TAIL'], ['ZEBRA', 'CROSSING'],
  ['ZEBRA', 'FISH'], ['ZIP', 'CODE'], ['ZIP', 'LINE'], ['ZIP', 'TIE'],
  ['FIRE', 'DRILL'], ['FIRE', 'ALARM'], ['FIRE', 'HYDRANT'], ['FIRE', 'ESCAPE'],
  ['FIRE', 'POKER'], ['FIRE', 'PIT'], ['FIRE', 'STORM'], ['FIRE', 'STARTER'],
  ['FIRE', 'WALK'], ['DRILL', 'BIT'], ['DRILL', 'PRESS'], ['DRILL', 'SERGEANT'],
  ['BIT', 'COIN'], ['BIT', 'PART'], ['COIN', 'TOSS'], ['COIN', 'PURSE'],
  ['COIN', 'SLOT'], ['COIN', 'FLIP'], ['COIN', 'OP'], ['SLOT', 'MACHINE'],
  ['MACHINE', 'GUN'], ['MACHINE', 'SHOP'], ['ESCAPE', 'ROUTE'], ['ESCAPE', 'HATCH'],
  ['ESCAPE', 'ROOM'], ['ESCAPE', 'ARTIST'], ['HATCH', 'BACK'], ['HATCH', 'WAY'],
  ['EAGLE', 'EYE'], ['HAWK', 'EYE'], ['HAWK', 'MOTH'], ['MOTH', 'BALL'],
  ['SPACE', 'HEATER'], ['SPACE', 'AGE'], ['CANNON', 'BALL'], ['CANNON', 'FIRE'],
  ['CANNON', 'FODDER'], ['POWDER', 'ROOM'], ['POWDER', 'KEG'], ['POWDER', 'PUFF'],
  ['HONEY', 'SUCKLE'], ['HONEY', 'BUN'], ['HONEY', 'BADGER'], ['STAR', 'FRUIT'],
  ['STAR', 'GAZE'], ['STAR', 'LING'], ['SLING', 'SHOT'], ['SHOT', 'CALLER'],
  ['TOP', 'SPIN'], ['GUN', 'SLINGER'], ['GUN', 'FIRE'], ['GUN', 'BOAT'],
  ['GUN', 'SHIP'], ['GUN', 'METAL'], ['DOG', 'PADDLE'], ['DOG', 'SITTER'],
  ['BRUSH', 'WOOD'], ['FALL', 'GUY'], ['FALL', 'BACK'], ['GUY', 'WIRE'],
  ['GUY', 'LINE'], ['WIRE', 'CUTTER'], ['WIRE', 'FRAME'], ['FRAME', 'SHOP'],
  ['HARD', 'WIRE'], ['HARD', 'BOILED'], ['SOFT', 'SPOKEN'], ['SOFT', 'BOILED'],
  ['MOON', 'CHILD'], ['ICE', 'CAP'], ['ICE', 'PICK'], ['ICE', 'BREAKER'],
  ['ICE', 'RINK'], ['ICE', 'TRAY'], ['ICE', 'STORM'], ['BREAKER', 'BOX'],
  ['CORN', 'FLOWER'], ['CORN', 'ROW'], ['CORN', 'HUSK'], ['CORN', 'MAZE'],
  ['FLOWER', 'SHOP'], ['FLOWER', 'CHILD'], ['FLOWER', 'GIRL'], ['GIRL', 'GUIDE'],
  ['GUIDE', 'BOOK'], ['GUIDE', 'LINE'], ['GUIDE', 'DOG'], ['GUIDE', 'POST'],
  ['SIDE', 'CAR'], ['SIDE', 'ARM'], ['SIDE', 'BURN'], ['SIDE', 'LINE'],
  ['SIDE', 'DISH'], ['SIDE', 'SADDLE'], ['ARM', 'LOCK'], ['ARM', 'WRESTLING'],
  ['WRESTLING', 'RING'], ['BOARD', 'MEETING'], ['HOUSE', 'FLY'], ['HOUSE', 'PARTY'],
  ['HOUSE', 'GUEST'], ['HOUSE', 'MATE'], ['HOUSE', 'PLANT'], ['HOUSE', 'KEY'],
  ['GUEST', 'ROOM'], ['GUEST', 'HOUSE'], ['GUEST', 'STAR'], ['GUEST', 'LIST'],
  ['GUEST', 'BOOK'], ['SHARK', 'TANK'], ['SHARK', 'FIN'], ['SHARK', 'BAIT'],
  ['BAIT', 'SHOP'], ['SHOP', 'TALK'], ['SHOP', 'FLOOR'], ['SHOP', 'WORN'],
  ['WORN', 'OUT'], ['OUT', 'SKIRT'], ['OUT', 'LIER'], ['OUT', 'RIDER'],
  ['OUT', 'POUR'], ['OUT', 'GROWN'], ['OUT', 'WEAR'], ['GROWN', 'UP'],
  ['STONE', 'HENGE'], ['STONE', 'FISH'], ['STONE', 'FRUIT'], ['CLOUD', 'BANK'],
  ['CLOUD', 'BERRY'], ['BANK', 'ROBBER'], ['BANK', 'VAULT'], ['BANK', 'HOLIDAY'],
  ['ROBBER', 'BARON'], ['HOLIDAY', 'SEASON'], ['HOLIDAY', 'PARTY'],   ['HOLIDAY', 'CARD'], ['SEASON', 'TICKET'], ['SEASON', 'FINALE'], ['SEASON', 'OPENER'],
  ['TICKET', 'BOOTH'], ['TICKET', 'STUB'], ['TICKET', 'TAKER'], ['TICKET', 'OFFICE'],
  ['TICKET', 'HOLDER'], ['INN', 'KEEPER'], ['GLOVE', 'BOX'], ['GLOVE', 'COMPARTMENT'],
  ['GLOVE', 'PUPPET'], ['BOX', 'KITE'], ['SPRING', 'BOARD'], ['SPRING', 'ROLL'],
  ['SPRING', 'WATER'], ['SPRING', 'CLEAN'], ['SPRING', 'LOADED'], ['SPRING', 'BOK'],
  ['CLEAN', 'ROOM'], ['ROOM', 'SERVICE'], ['ROOM', 'KEY'], ['ROOM', 'TEMPERATURE'],
  ['SERVICE', 'ROAD'], ['ROAD', 'HOG'], ['ROAD', 'RAGE'], ['ROAD', 'WORK'],
  ['ROAD', 'SHOW'], ['ROAD', 'WARRIOR'], ['HOG', 'TIE'], ['HOG', 'WILD'],
  ['TIDE', 'MARK'], ['SHEET', 'CAKE'], ['CAKE', 'SHOP'], ['CAKE', 'MIX'],
  ['MIX', 'MASTER'], ['MASTER', 'WORK'], ['MASTER', 'STROKE'], ['NOTE', 'PAPER'],
  ['PAPER', 'MILL'], ['PAPER', 'ROUTE'], ['WEIGHT', 'ROOM'],
  ['WEIGHT', 'LIFTER'], ['WHITE', 'CAP'], ['WHITE', 'LIE'], ['WHITE', 'SMITH'],
  ['WHITE', 'TAIL'], ['TAIL', 'FEATHER'],
  ['NEWS', 'ANCHOR'], ['STRAIGHT', 'ARROW'], ['STRAIGHT', 'JACKET'], ['STRAIGHT', 'EDGE'],
  ['STRAIGHT', 'AWAY'], ['STRAIGHT', 'FACE'], ['TOP', 'BRASS'], ['TOP', 'BANANA'],
  ['FIRE', 'BRICK'], ['ICE', 'BUCKET'], ['ICE', 'WINE'], ['WATER', 'CANNON'],
  ['LOOSE', 'CANNON'], ['LOOSE', 'END'], ['LOOSE', 'CHANGE'], ['LOOSE', 'LEAF'],
  ['BLACK', 'CHERRY'], ['BLACK', 'DIAMOND'], ['BLACK', 'MAGIC'], ['BLACK', 'SHEEP'],
  ['BLACK', 'SWAN'], ['BLACK', 'WALNUT'], ['SPRING', 'CHICKEN'], ['FLEA', 'CIRCUS'],
  ['FLEA', 'MARKET'], ['FLEA', 'BITE'], ['FLEA', 'BAG'], ['TRIPLE', 'CROWN'],
  ['TRIPLE', 'PLAY'], ['TRIPLE', 'JUMP'], ['LOADED', 'DICE'], ['LOADED', 'QUESTION'],
  ['MOTHER', 'EARTH'], ['WHITE', 'ELEPHANT'], ['WHITE', 'WINE'], ['FOR', 'EVER'],
  ['FOR', 'GIVE'], ['FOR', 'GET'], ['FOR', 'SAKE'], ['FOR', 'BID'],
  ['FOR', 'TUNE'], ['HOT', 'FUDGE'], ['AIR', 'GUITAR'], ['BASS', 'GUITAR'],
  ['BASS', 'DRUM'], ['BASS', 'LINE'], ['BASS', 'BOAT'], ['NIGHT', 'HAWK'],
  ['SEA', 'HAWK'], ['SEA', 'TURTLE'], ['WAR', 'HAWK'], ['HEAT', 'LIGHTNING'],
  ['CHAIN', 'LIGHTNING'], ['ROCK', 'LOBSTER'], ['SALT', 'MARSH'], ['HAND', 'MIRROR'],
  ['MAGIC', 'MUSHROOM'], ['LOVE', 'NEST'], ['LOVE', 'SEAT'], ['LOVE', 'BIRD'],
  ['LOVE', 'LETTER'], ['LOVE', 'STORY'], ['LOVE', 'BUG'], ['POOL', 'NOODLE'],
  ['POISON', 'OAK'], ['POISON', 'IVY'], ['POISON', 'PEN'], ['POISON', 'PILL'],
  ['LEAD', 'PENCIL'], ['LEAD', 'SINGER'], ['LEAD', 'FOOT'], ['GUINEA', 'PIG'],
  ['GUINEA', 'FOWL'], ['THROW', 'PILLOW'], ['PAN', 'PIZZA'], ['FRONT', 'PORCH'],
  ['BACK', 'PORCH'], ['SWEET', 'POTATO'], ['COUCH', 'POTATO'], ['COUCH', 'CUSHION'],
  ['COUCH', 'SURF'], ['WORLD', 'RECORD'], ['WORLD', 'WAR'], ['WORLD', 'SERIES'],
  ['WORLD', 'CUP'], ['WORLD', 'CLASS'], ['WORLD', 'WIDE'], ['TRACK', 'RECORD'],
  ['CORAL', 'REEF'], ['CORAL', 'SNAKE'], ['WILD', 'RICE'], ['WILD', 'ROSE'],
  ['BROWN', 'RICE'], ['TEA', 'ROSE'], ['FOAM', 'RUBBER'], ['FOAM', 'PARTY'],
  ['FOAM', 'FINGER'], ['PINK', 'SALMON'], ['PINK', 'SLIP'], ['PINK', 'EYE'],
  ['BLUE', 'SKY'], ['FULL', 'STEAM'], ['FULL', 'MOON'], ['FULL', 'BACK'],
  ['FULL', 'STOP'], ['FULL', 'HOUSE'], ['FULL', 'TIME'], ['LAST', 'STRAW'],
  ['LAST', 'SUPPER'], ['PAPER', 'TIGER'], ['SOFT', 'TOUCH'], ['CHEW', 'TOY'],
  ['CHEW', 'STICK'], ['COLD', 'TURKEY'], ['BEACH', 'UMBRELLA'], ['RED', 'VELVET'],
  ['RED', 'WINE'], ['SHOTGUN', 'WEDDING'], ['WHOLE', 'WHEAT'], ['WHOLE', 'SALE'],
  ['WHOLE', 'SOME'], ['WHOLE', 'MILK'], ['BAY', 'WINDOW'], ['BAY', 'LEAF'],
  ['SHOP', 'WINDOW'], ['WITCH', 'HAZEL'], ['BLOW', 'TORCH'], ['BLOW', 'DRYER'],
  ['BLOW', 'OUT'], ['BLOW', 'HORN'], ['DRYER', 'SHEET'], ['ANGEL', 'FISH'],
  ['ANGEL', 'FOOD'], ['ANGEL', 'HAIR'], ['BROWNIE', 'POINT'], ['CHAMBER', 'MAID'],
  ['CHAMBER', 'MUSIC'], ['CHAMBER', 'POT'], ['CLAP', 'TRAP'], ['CROSSING', 'GUARD'],
  ['DOVE', 'TAIL'], ['DUTCH', 'OVEN'], ['FAT', 'CAT'], ['FLAP', 'JACK'],
  ['FUEL', 'TANK'], ['JEWEL', 'BOX'], ['JEWEL', 'CASE'], ['JUICE', 'BOX'],
  ['JUICE', 'BAR'], ['KNUCKLE', 'BALL'], ['KNUCKLE', 'HEAD'], ['LAYER', 'CAKE'],
  ['LILY', 'PAD'], ['MEETING', 'HOUSE'], ['MEETING', 'ROOM'], ['MEETING', 'PLACE'],
  ['MELT', 'DOWN'], ['MOUTH', 'WASH'], ['MOUTH', 'PIECE'], ['MOUTH', 'GUARD'],
  ['PANTS', 'SUIT'], ['PART', 'TIME'], ['PILL', 'BOX'], ['PILL', 'BUG'],
  ['PULL', 'OVER'], ['PULL', 'UP'], ['SCIENCE', 'FAIR'], ['SCIENCE', 'FICTION'],
  ['SEARCH', 'LIGHT'], ['SEARCH', 'PARTY'], ['SEARCH', 'WARRANT'], ['SECOND', 'HAND'],
  ['SECOND', 'BASE'], ['SKETCH', 'BOOK'], ['SKETCH', 'PAD'], ['SPICE', 'RACK'],
  ['STAKE', 'OUT'], ['STARTER', 'HOME'], ['STRIKE', 'OUT'], ['STRIKE', 'ZONE'],
  ['TRAY', 'TABLE'], ['BEAUTY', 'MARK'], ['BEAUTY', 'SLEEP'], ['BEAUTY', 'SHOP'],
  ['BEAUTY', 'QUEEN'], ['RELIEF', 'PITCHER'],
];

// ── Build directed adjacency + vocabulary ───────────────────────────
// Only A -> B is walkable (never the reverse), so a chain always
// reads as real compounds in the order the player traces them.
const outAdj = new Map();
const allWords = new Set();
function addOut(a, b) {
  if (!outAdj.has(a)) outAdj.set(a, new Set());
  outAdj.get(a).add(b);
}
for (const [a, b] of EDGES) {
  allWords.add(a); allWords.add(b);
  addOut(a, b);
}
const VOCAB = [...allWords];

// ── Deterministic RNG (mulberry32), seeded per date so re-runs are stable ──
function seedFromString(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}
function mulberry32(seed) {
  let a = seed;
  return function rand() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(arr, rand) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function pick(arr, rand) { return arr[Math.floor(rand() * arr.length)]; }

// ── Recency-weighted pick ────────────────────────────────────────────
// `lastUsed` maps word -> the day-number (see dayNum below) it last
// appeared on. Weight grows with how many days it's been idle, so
// among words that pass the cooldown gate, the longest-idle ones are
// still favored rather than picked uniformly.
function idleDays(word, lastUsed, dayNum) {
  const last = lastUsed.get(word);
  return last === undefined ? 10000 : dayNum - last;
}
// `uses` (optional) counts how many times each word has been a solution
// word. Dividing by it makes rarely-used words win over hubs even after
// both have rested past the idle cap, so over a long run the whole bank
// gets used instead of the same few hundred words cycling.
function weightedPick(arr, lastUsed, dayNum, rand, uses) {
  const weights = arr.map((w) => {
    const idle = Math.min(idleDays(w, lastUsed, dayNum), 120);
    const n = uses ? (uses.get(w) || 0) : 0;
    return idle / ((1 + n) * (1 + n));
  });
  const total = weights.reduce((s, w) => s + w, 0);
  let r = rand() * total;
  for (let i = 0; i < arr.length; i++) {
    r -= weights[i];
    if (r <= 0) return arr[i];
  }
  return arr[arr.length - 1];
}

// ── Random-walk a word chain of target length through the graph ────
// `cooldown` is the minimum number of days a word must sit idle
// before it's allowed to reappear. This targets what players actually
// notice (the SAME word showing up every few days) rather than
// capping lifetime totals, which a structural chokepoint (e.g. WAY's
// only outgoing edge is WAY->SIDE, or THRESHOLD/STRANGLEHOLD/
// STRONGHOLD all only going to HOLD) can't honor forever anyway: a
// handful of words simply don't have enough real English compounds
// to always offer a fresh alternative. Letting them recur after a
// cooldown, instead of forbidding them for the whole run, avoids
// just shifting the pile-up onto whichever other sink is still fresh.
function buildChain(targetLen, rand, history, dayNum, cooldown, linkCooldown, maxAttempts = 400) {
  const lastUsed = history.chain;
  const linkFresh = (a, b) => idleDays(`${a}>${b}`, history.link, dayNum) >= linkCooldown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const eligible = (w) => idleDays(w, lastUsed, dayNum) >= cooldown;
    const startOptions = VOCAB.filter(eligible);
    const start = weightedPick(startOptions.length ? startOptions : VOCAB, lastUsed, dayNum, rand, history.uses);
    const chain = [start];
    const used = new Set([start]);
    let stuck = false;
    while (chain.length < targetLen) {
      const current = chain[chain.length - 1];
      const outs = outAdj.get(current) || new Set();
      const candidates = [...outs].filter((n) => !used.has(n) && eligible(n) && linkFresh(current, n));
      if (candidates.length === 0) { stuck = true; break; }
      // Prefer neighbors that still have room to keep going, when any
      // exist, but choose among them by idle time, not blind luck.
      const withRoom = candidates.filter((n) => [...(outAdj.get(n) || [])].some((nn) => !used.has(nn) && eligible(nn) && linkFresh(n, nn)));
      const pool = withRoom.length ? withRoom : candidates;
      const next = weightedPick(pool, lastUsed, dayNum, rand, history.uses);
      chain.push(next);
      used.add(next);
    }
    if (!stuck && chain.length === targetLen) return chain;
  }
  return null;
}

// ── Self-avoiding path of exact length on an R x C grid ─────────────
function buildGridPath(len, rand, rows = GRID_SIZE, cols = GRID_SIZE, maxAttempts = 800) {
  const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const startR = Math.floor(rand() * rows);
    const startC = Math.floor(rand() * cols);
    const path = [[startR, startC]];
    const visited = new Set([`${startR},${startC}`]);
    let ok = true;
    while (path.length < len) {
      const [r, c] = path[path.length - 1];
      const options = shuffle(dirs, rand)
        .map(([dr, dc]) => [r + dr, c + dc])
        .filter(([nr, nc]) => nr >= 0 && nr < rows && nc >= 0 && nc < cols && !visited.has(`${nr},${nc}`));
      if (options.length === 0) { ok = false; break; }
      const next = options[0];
      path.push(next);
      visited.add(`${next[0]},${next[1]}`);
    }
    if (ok && path.length === len) return path;
  }
  return null;
}

function isAdjacent([r1, c1], [r2, c2]) {
  return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
}

// True when the board has any second START -> END route made only of
// bank links. useGameState accepts just the listed solution, so such a
// board would reject a legitimate answer.
function hasAlternateRoute({ grid, start, end, solution }) {
  const key = ([r, c]) => r * GRID_SIZE + c;
  const want = solution.map(key).join();
  const seen = new Set();
  function walk(cell, route) {
    if (key(cell) === key(end)) return route.join() !== want;
    const outs = outAdj.get(grid[cell[0]][cell[1]]);
    if (!outs) return false;
    for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const next = [cell[0] + dr, cell[1] + dc];
      const word = grid[next[0]]?.[next[1]];
      if (!word || seen.has(key(next)) || !outs.has(word)) continue;
      seen.add(key(next));
      if (walk(next, [...route, key(next)])) return true;
      seen.delete(key(next));
    }
    return false;
  }
  seen.add(key(start));
  return walk(start, [key(start)]);
}

function recordUse(history, puzzle, dayNum) {
  const set = (map, k) => { if (!(map.get(k) > dayNum)) map.set(k, dayNum); };
  for (const w of puzzle.grid.flat()) set(history.grid, w);
  for (const [r, c] of puzzle.solution) {
    const w = puzzle.grid[r][c];
    set(history.chain, w);
    history.uses.set(w, (history.uses.get(w) || 0) + 1);
  }
  for (let i = 1; i < puzzle.solution.length; i++) {
    const [a, b] = [puzzle.solution[i - 1], puzzle.solution[i]].map(([r, c]) => puzzle.grid[r][c]);
    set(history.link, `${a}>${b}`);
  }
}

function buildPuzzle(dateKey, history, dayNum, baseCooldown) {
  const lastUsed = history.grid;
  // --salt lets a single-date patch try alternative layouts.
  const rand = mulberry32(seedFromString(dateKey + (args.salt ? `#${args.salt}` : '')));
  for (let outer = 0; outer < 200; outer++) {
    // Relax gradually if the strict version can't find a chain, so a
    // date never fails outright. Links relax far less than words: a
    // repeated pair is more noticeable than a repeated word.
    const relax = outer / 200;
    const cooldown = Math.ceil(baseCooldown * (1 - relax));
    const linkCooldown = Math.ceil(LINK_COOLDOWN * (1 - relax / 2));
    const targetLen = MIN_CHAIN + Math.floor(rand() * (MAX_CHAIN - MIN_CHAIN + 1));
    const chain = buildChain(targetLen, rand, history, dayNum, cooldown, linkCooldown);
    if (!chain) continue;
    const gridPath = buildGridPath(chain.length, rand);
    if (!gridPath) continue;

    const grid = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
    chain.forEach((word, i) => {
      const [r, c] = gridPath[i];
      grid[r][c] = word;
    });

    const usedWords = new Set(chain);
    const eligibleFiller = VOCAB.filter((w) => !usedWords.has(w) && idleDays(w, lastUsed, dayNum) >= FILLER_COOLDOWN);
    const fillerCandidates = eligibleFiller.length ? eligibleFiller : VOCAB.filter((w) => !usedWords.has(w));
    const fillerPool = [];
    const fillerPicked = new Set();
    while (fillerPool.length < fillerCandidates.length) {
      const remaining = fillerCandidates.filter((w) => !fillerPicked.has(w));
      const next = weightedPick(remaining, lastUsed, dayNum, rand);
      fillerPicked.add(next);
      fillerPool.push(next);
    }
    let fillerIdx = 0;
    let fillerOk = true;
    for (let r = 0; r < GRID_SIZE && fillerOk; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (grid[r][c] === null) {
          if (fillerIdx >= fillerPool.length) { fillerOk = false; break; }
          grid[r][c] = fillerPool[fillerIdx++];
        }
      }
    }
    if (!fillerOk) continue;

    const connections = [];
    for (let i = 0; i < chain.length - 1; i++) connections.push([chain[i], chain[i + 1]]);

    const puzzle = {
      grid,
      start: gridPath[0],
      end: gridPath[gridPath.length - 1],
      solution: gridPath,
      connections,
    };

    if (verifyPuzzle(puzzle) && !hasAlternateRoute(puzzle)) {
      recordUse(history, puzzle, dayNum);
      return puzzle;
    }
  }
  throw new Error(`Failed to build a puzzle for ${dateKey} after 200 attempts`);
}

function verifyPuzzle(puzzle) {
  const { grid, solution, connections } = puzzle;
  if (solution.length < MIN_CHAIN || solution.length > MAX_CHAIN) return false;
  for (let i = 1; i < solution.length; i++) {
    if (!isAdjacent(solution[i - 1], solution[i])) return false;
  }
  if (connections.length !== solution.length - 1) return false;
  const flat = grid.flat();
  if (new Set(flat).size !== flat.length) return false; // no duplicate words on one grid
  for (let i = 0; i < solution.length - 1; i++) {
    const wordA = grid[solution[i][0]][solution[i][1]];
    const wordB = grid[solution[i + 1][0]][solution[i + 1][1]];
    const [ca, cb] = connections[i];
    if (ca !== wordA || cb !== wordB) return false;
  }
  return true;
}

// ── Main ──────────────────────────────────────────────────────────
function dateRange(from, to) {
  const dates = [];
  let d = new Date(from + 'T00:00:00Z');
  const end = new Date(to + 'T00:00:00Z');
  while (d <= end) {
    dates.push(d.toISOString().slice(0, 10));
    d = new Date(d.getTime() + 86400000);
  }
  return dates;
}
function dayNumOf(dateKey) { return Math.floor(new Date(dateKey + 'T00:00:00Z').getTime() / 86400000); }

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v ?? true];
}));

const DRY_RUN = !!args['dry-run'];

const existing = JSON.parse(readFileSync(PUZZLES_PATH, 'utf8'));
const { from: FROM, to: TO } = resolveRange(args, Object.keys(existing), todayEt());
const dates = dateRange(FROM, TO);
const regenSet = new Set(dates);

// Seed last-used days from every puzzle NOT being regenerated
// (locked, already-playable days) so freshly generated days respect
// the real cooldown relative to whenever a word last actually
// appeared, instead of starting with a blank slate.
const history = { grid: new Map(), chain: new Map(), link: new Map(), uses: new Map() };
for (const [dateKey, puzzle] of Object.entries(existing)) {
  // Later locked days can't count as "already seen".
  if (!regenSet.has(dateKey) && dateKey < FROM) recordUse(history, puzzle, dayNumOf(dateKey));
}

// --respect-future (single-date patch only): also count days AFTER the
// regenerated date, mirrored to the same distance in the past, so the
// patched day keeps its spacing from the days that follow it too.
if (args['respect-future']) {
  if (FROM !== TO) throw new Error('--respect-future needs --from and --to to be the same date');
  const dn = dayNumOf(FROM);
  for (const [dateKey, puzzle] of Object.entries(existing)) {
    if (dateKey > TO) recordUse(history, puzzle, 2 * dn - dayNumOf(dateKey));
  }
}

// Minimum idle days before reuse: solution words, solution links, filler.
const COOLDOWN = Number(args.cooldown) || 45;
const LINK_COOLDOWN = 180;
const FILLER_COOLDOWN = 7;

let generated = 0;
for (const dateKey of dates) {
  existing[dateKey] = buildPuzzle(dateKey, history, dayNumOf(dateKey), COOLDOWN);
  generated++;
  if (args.progress) process.stderr.write(`PROGRESS ${generated}/${dates.length} ${dateKey}\n`);
}

console.log(`Generated ${generated} puzzles from ${FROM} to ${TO} (grid ${GRID_SIZE}x${GRID_SIZE}, chain ${MIN_CHAIN}-${MAX_CHAIN}).`);
console.log(`Vocabulary size: ${VOCAB.length} words, ${EDGES.length} edges.`);

if (DRY_RUN) {
  console.log('Dry run, not writing. Sample puzzle:', JSON.stringify(existing[dates[0]], null, 2));
} else {
  const sortedKeys = Object.keys(existing).sort();
  const out = {};
  for (const k of sortedKeys) out[k] = existing[k];
  writeFileSync(PUZZLES_PATH, JSON.stringify(out, null, 2) + '\n');
  console.log(`Wrote ${PUZZLES_PATH}`);
}
