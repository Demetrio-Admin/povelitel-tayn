/**
 * Start from a browser-recorded old trial7 save (0b0f89d) with a live crop and
 * the first cache already claimed. Replay it through the real hosted links.
 * All subsequent rewards/actions use visible Playwright touch or mouse input.
 *
 * Build the isolated static preview (not the main game):
 * npx vite build --config vite.economy.config.js
 * node tools/economy/prepare-preview.mjs
 * node tests/e2e/economy-familiar.mjs
 *
 * ECONOMY_DIST/ECONOMY_VIEWPORTS/ECONOMY_SCREENSHOTS/CHROMIUM_EXECUTABLE_PATH
 * override the preview directory, widths, screenshot directory and Chromium.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';
import { watchPhysicalWorld, physicalWalk } from './economy-walk.mjs';
import { foxCache2, waterPool } from '../../src/economy/springWorld.js';

const dist = path.resolve(process.env.ECONOMY_DIST || fileURLToPath(new URL('../../dist-economy-preview/', import.meta.url)));
const sizes = [[360, 640, 'warlock'], [390, 844, 'witch'], [1280, 800, 'warlock']]
  .filter(([w]) => !process.env.ECONOMY_VIEWPORTS || process.env.ECONOMY_VIEWPORTS.split(',').includes(String(w)));
const shots = process.env.ECONOMY_SCREENSHOTS;
// Captured with ordinary touch/mouse play of economy-DBXm77yG.js at 0b0f89d.
// 50 old events: rescue, Agafya/Veda sales, the original spring/cache, then a
// new 90-second crop. No personal saves, no cloned source/reducer logic.
// The first ordinal numbers are real event timestamps, not authored state.
const fixture = {
  witch: {
    save: {
      "version": 1,
      "now": 1797321850078,
      "history": [
        {"type":"SELECT","now":1797321601180,"hero":"witch"},
        {"type":"INTRO","now":1797321603780},
        {"type":"CLEAN","now":1797321605332,"id":"cobweb"},
        {"type":"CLEAN","now":1797321607582,"id":"rubbish"},
        {"type":"CLEAN","now":1797321609061,"id":"broom"},
        {"type":"GATHER","now":1797321612096,"id":"wood1"},
        {"type":"GATHER","now":1797321612688,"id":"stone1"},
        {"type":"GATHER","now":1797321613792,"id":"stone2"},
        {"type":"REPAIR","now":1797321616731,"target":"hearth"},
        {"type":"CAST","now":1797321617086,"target":"hearth","spell":"fire"},
        {"type":"GATHER","now":1797321620560,"id":"wood2"},
        {"type":"REPAIR","now":1797321624025,"target":"cauldron"},
        {"type":"GORAN","now":1797321626181},
        {"type":"GATHER","now":1797321627760,"id":"herb1"},
        {"type":"CAST","now":1797321627937,"target":"log","spell":"telekinesis"},
        {"type":"GATHER","now":1797321628864,"id":"mushroom1"},
        {"type":"ADD","now":1797321631863,"item":"herb","orderId":"help"},
        {"type":"ADD","now":1797321631963,"item":"mushroom","orderId":"help"},
        {"type":"BREW","now":1797321632064,"orderId":"help"},
        {"type":"COLLECT","now":1797321651339,"orderId":"help"},
        {"type":"HEAL","now":1797321653438},
        {"type":"FREE_START","now":1797321653438,"id":"trial7"},
        {"type":"FREE_ACCEPT","now":1797321658437,"orderId":"job-story-agafya"},
        {"type":"GATHER","now":1797321664453,"id":"herb2"},
        {"type":"GATHER","now":1797321666789,"id":"herb3"},
        {"type":"GATHER","now":1797321669365,"id":"mushroom2"},
        {"type":"GATHER","now":1797321672389,"id":"mushroom3"},
        {"type":"FREE_BREW","now":1797321677004,"kind":"P"},
        {"type":"COLLECT","now":1797321738257,"orderId":"pot-1"},
        {"type":"FREE_SELL","now":1797321745275,"target":"gardener","orderId":"job-story-agafya"},
        {"type":"FREE_ACCEPT","now":1797321748949,"orderId":"job-story-veda"},
        {"type":"GATHER","now":1797321754641,"id":"herb4"},
        {"type":"GATHER","now":1797321760065,"id":"herb5"},
        {"type":"GATHER","now":1797321768017,"id":"mushroom4"},
        {"type":"GATHER","now":1797321770225,"id":"mushroom5"},
        {"type":"FREE_BREW","now":1797321775513,"kind":"P"},
        {"type":"SPRING_START","now":1797321785873},
        {"type":"SPRING_MOVE","now":1797321789178,"id":"crescent","spell":"telekinesis","choice":"crescent"},
        {"type":"SPRING_MOVE","now":1797321789663,"id":"star","spell":"telekinesis","choice":"star"},
        {"type":"SPRING_MOVE","now":1797321790144,"id":"spiral","spell":"telekinesis","choice":"spiral"},
        {"type":"SPRING_HEAT","now":1797321792712,"id":"right","spell":"fire","choice":"70"},
        {"type":"SPRING_HEAT","now":1797321793846,"id":"left","spell":"fire","choice":"42"},
        {"type":"SPRING_HEAT","now":1797321795278,"id":"center","spell":"fire","choice":"55"},
        {"type":"SPRING_AWAKEN","now":1797321795813},
        {"type":"FOX_SENSE","now":1797321796562},
        {"type":"FOX_CACHE","now":1797321797762},
        {"type":"COLLECT","now":1797321837830,"orderId":"pot-2"},
        {"type":"FREE_SELL","now":1797321842330,"target":"veda","orderId":"job-story-veda"},
        {"type":"PLACE","now":1797321849261,"valid":true,"position":{"x":1185,"y":4714}},
        {"type":"PLANT","now":1797321850078}
      ],
      "stage": "free",
      "hero": "witch",
      "cleaned": ["cobweb","rubbish","broom"],
      "hearthRepaired": true,
      "hearthLit": true,
      "potLevel": 1,
      "coins": 60,
      "sapphires": 5,
      "xp": 55,
      "magic": {"fire":1,"telekinesis":1},
      "cat": {"talked":false,"petted":false,"heat":false},
      "bellows": false,
      "village": {},
      "inventory": {"tonic":0,"balm":0,"frost":0,"essence":0,"wood":0,"stone":0,"herb":0,"mushroom":0,"dust":1,"resin":0,"rare":1,"potion":0,"coating":0,"lantern":0},
      "nodes": {"wood1":{"uses":1,"day":20802,"readyAt":1797321612096},"stone1":{"uses":1,"day":20802,"readyAt":1797321612688},"stone2":{"uses":1,"day":20802,"readyAt":1797321613792},"wood2":{"uses":1,"day":20802,"readyAt":1797321620560},"herb1":{"uses":1,"day":20802,"readyAt":1797321807760},"mushroom1":{"uses":1,"day":20802,"readyAt":1797321778864},"herb2":{"uses":1,"day":20802,"readyAt":1797321844453},"herb3":{"uses":1,"day":20802,"readyAt":1797321846789},"mushroom2":{"uses":1,"day":20802,"readyAt":1797321819365},"mushroom3":{"uses":1,"day":20802,"readyAt":1797321822389},"herb4":{"uses":1,"day":20802,"readyAt":1797321934641},"herb5":{"uses":1,"day":20802,"readyAt":1797321940065},"mushroom4":{"uses":1,"day":20802,"readyAt":1797321918017},"mushroom5":{"uses":1,"day":20802,"readyAt":1797321920225}},
      "gathered": ["wood1","stone1","stone2","wood2","herb4","herb5","mushroom4","mushroom5"],
      "logMoved": true,
      "trailOpen": false,
      "bird": "away",
      "bed": {"x":1185,"y":4714},
      "crop": {"plantedAt":1797321850078,"readyAt":1797321940078},
      "gardenLevel": 0,
      "planted": true,
      "harvested": false,
      "harvests": 0,
      "orders": 2,
      "brew": [],
      "brewing": null,
      "mortar": false,
      "dryer": false,
      "lanternLit": false,
      "lanternShade": false,
      "settlement": null,
      "daily": {"lastDay":null,"streak":0},
      "extra": null,
      "extraSold": 0,
      "extraDays": {"P":null,"S":null},
      "free": {"upgrades":{"bed":true,"mortar":false,"dryer":false,"growth":false,"pot":false,"hearth":false,"tk":false,"fire":false},"sold":{"P":2,"A":0,"B":0,"S":0,"F":0,"T":0},"legacy":null,"trials":{"tk":0,"fire":0},"turns":{},"premium":{},"accepted":[],"tracked":null,"dailyHeld":null,"dailySold":null,"oldPot":false,"prepaid":null,"brewSeq":2,"knifeUses":0,"spoonUses":0,"picked":8,"cut":false,"pathReward":false,"deliveryReward":false,"chapter":{"done":["agafya","veda"],"rune":0},"adventure":{"started":true,"stones":["crescent","star","spiral"],"flames":["right","left","center"],"fox":true,"sensed":true,"claimed":true}},
      "springOpen": false
    },
    preFree: {
      "version": 1,
      "now": 1797321651339,
      "history": [
        {"type":"SELECT","now":1797321601180,"hero":"witch"},
        {"type":"INTRO","now":1797321603780},
        {"type":"CLEAN","now":1797321605332,"id":"cobweb"},
        {"type":"CLEAN","now":1797321607582,"id":"rubbish"},
        {"type":"CLEAN","now":1797321609061,"id":"broom"},
        {"type":"GATHER","now":1797321612096,"id":"wood1"},
        {"type":"GATHER","now":1797321612688,"id":"stone1"},
        {"type":"GATHER","now":1797321613792,"id":"stone2"},
        {"type":"REPAIR","now":1797321616731,"target":"hearth"},
        {"type":"CAST","now":1797321617086,"target":"hearth","spell":"fire"},
        {"type":"GATHER","now":1797321620560,"id":"wood2"},
        {"type":"REPAIR","now":1797321624025,"target":"cauldron"},
        {"type":"GORAN","now":1797321626181},
        {"type":"GATHER","now":1797321627760,"id":"herb1"},
        {"type":"CAST","now":1797321627937,"target":"log","spell":"telekinesis"},
        {"type":"GATHER","now":1797321628864,"id":"mushroom1"},
        {"type":"ADD","now":1797321631863,"item":"herb","orderId":"help"},
        {"type":"ADD","now":1797321631963,"item":"mushroom","orderId":"help"},
        {"type":"BREW","now":1797321632064,"orderId":"help"},
        {"type":"COLLECT","now":1797321651339,"orderId":"help"}
      ],
      "stage": "heal",
      "hero": "witch",
      "cleaned": ["cobweb","rubbish","broom"],
      "hearthRepaired": true,
      "hearthLit": true,
      "potLevel": 1,
      "coins": 0,
      "sapphires": 0,
      "xp": 20,
      "magic": {"fire":1,"telekinesis":1},
      "cat": {"talked":false,"petted":false,"heat":false},
      "bellows": false,
      "village": {},
      "inventory": {"wood":0,"stone":0,"herb":0,"mushroom":0,"dust":1,"resin":0,"rare":0,"potion":1,"coating":0,"lantern":0},
      "nodes": {"wood1":{"uses":1,"day":20802,"readyAt":1797321612096},"stone1":{"uses":1,"day":20802,"readyAt":1797321612688},"stone2":{"uses":1,"day":20802,"readyAt":1797321613792},"wood2":{"uses":1,"day":20802,"readyAt":1797321620560},"herb1":{"uses":1,"day":20802,"readyAt":1797321807760},"mushroom1":{"uses":1,"day":20802,"readyAt":1797321778864}},
      "gathered": ["wood1","stone1","stone2","wood2","herb1","mushroom1"],
      "logMoved": true,
      "trailOpen": false,
      "bird": "injured",
      "bed": null,
      "crop": null,
      "gardenLevel": 0,
      "planted": false,
      "harvested": false,
      "harvests": 0,
      "orders": 0,
      "brew": [],
      "brewing": null,
      "mortar": false,
      "dryer": false,
      "lanternLit": false,
      "lanternShade": false,
      "settlement": null,
      "daily": {"lastDay":null,"streak":0},
      "extra": null,
      "extraSold": 0,
      "extraDays": {"P":null,"S":null}
    }
  },
  warlock: {
    save: {
      "version": 1,
      "now": 1797321866951,
      "history": [
        {"type":"SELECT","now":1797321610081,"hero":"warlock"},
        {"type":"INTRO","now":1797321612764},
        {"type":"CLEAN","now":1797321614333,"id":"cobweb"},
        {"type":"CLEAN","now":1797321616591,"id":"rubbish"},
        {"type":"CLEAN","now":1797321618033,"id":"broom"},
        {"type":"GATHER","now":1797321621008,"id":"wood1"},
        {"type":"GATHER","now":1797321621568,"id":"stone1"},
        {"type":"GATHER","now":1797321622641,"id":"stone2"},
        {"type":"REPAIR","now":1797321625551,"target":"hearth"},
        {"type":"CAST","now":1797321626076,"target":"hearth","spell":"fire"},
        {"type":"GATHER","now":1797321629552,"id":"wood2"},
        {"type":"REPAIR","now":1797321632965,"target":"cauldron"},
        {"type":"GORAN","now":1797321635081},
        {"type":"GATHER","now":1797321636656,"id":"herb1"},
        {"type":"CAST","now":1797321637027,"target":"log","spell":"telekinesis"},
        {"type":"GATHER","now":1797321637903,"id":"mushroom1"},
        {"type":"ADD","now":1797321640796,"item":"herb","orderId":"help"},
        {"type":"ADD","now":1797321640882,"item":"mushroom","orderId":"help"},
        {"type":"BREW","now":1797321640940,"orderId":"help"},
        {"type":"COLLECT","now":1797321660167,"orderId":"help"},
        {"type":"HEAL","now":1797321662257},
        {"type":"FREE_START","now":1797321662257,"id":"trial7"},
        {"type":"FREE_ACCEPT","now":1797321674193,"orderId":"job-story-agafya"},
        {"type":"GATHER","now":1797321681754,"id":"herb2"},
        {"type":"GATHER","now":1797321683850,"id":"herb3"},
        {"type":"GATHER","now":1797321686427,"id":"mushroom2"},
        {"type":"GATHER","now":1797321689578,"id":"mushroom3"},
        {"type":"FREE_BREW","now":1797321694191,"kind":"P"},
        {"type":"COLLECT","now":1797321755433,"orderId":"pot-1"},
        {"type":"FREE_SELL","now":1797321762480,"target":"gardener","orderId":"job-story-agafya"},
        {"type":"FREE_ACCEPT","now":1797321765805,"orderId":"job-story-veda"},
        {"type":"GATHER","now":1797321771730,"id":"herb4"},
        {"type":"GATHER","now":1797321777057,"id":"herb5"},
        {"type":"GATHER","now":1797321784913,"id":"mushroom4"},
        {"type":"GATHER","now":1797321787249,"id":"mushroom5"},
        {"type":"FREE_BREW","now":1797321792480,"kind":"P"},
        {"type":"SPRING_START","now":1797321803089},
        {"type":"SPRING_MOVE","now":1797321806412,"id":"crescent","spell":"telekinesis","choice":"crescent"},
        {"type":"SPRING_MOVE","now":1797321806744,"id":"star","spell":"telekinesis","choice":"star"},
        {"type":"SPRING_MOVE","now":1797321807095,"id":"spiral","spell":"telekinesis","choice":"spiral"},
        {"type":"SPRING_HEAT","now":1797321809913,"id":"right","spell":"fire","choice":"71"},
        {"type":"SPRING_HEAT","now":1797321811008,"id":"left","spell":"fire","choice":"40"},
        {"type":"SPRING_HEAT","now":1797321812424,"id":"center","spell":"fire","choice":"55"},
        {"type":"SPRING_AWAKEN","now":1797321813092},
        {"type":"FOX_SENSE","now":1797321814078},
        {"type":"FOX_CACHE","now":1797321815409},
        {"type":"COLLECT","now":1797321854771,"orderId":"pot-2"},
        {"type":"FREE_SELL","now":1797321859401,"target":"veda","orderId":"job-story-veda"},
        {"type":"PLACE","now":1797321866200,"valid":true,"position":{"x":1185,"y":4714}},
        {"type":"PLANT","now":1797321866951}
      ],
      "stage": "free",
      "hero": "warlock",
      "cleaned": ["cobweb","rubbish","broom"],
      "hearthRepaired": true,
      "hearthLit": true,
      "potLevel": 1,
      "coins": 60,
      "sapphires": 5,
      "xp": 55,
      "magic": {"fire":1,"telekinesis":1},
      "cat": {"talked":false,"petted":false,"heat":false},
      "bellows": false,
      "village": {},
      "inventory": {"tonic":0,"balm":0,"frost":0,"essence":0,"wood":0,"stone":0,"herb":0,"mushroom":0,"dust":1,"resin":0,"rare":1,"potion":0,"coating":0,"lantern":0},
      "nodes": {"wood1":{"uses":1,"day":20802,"readyAt":1797321621008},"stone1":{"uses":1,"day":20802,"readyAt":1797321621568},"stone2":{"uses":1,"day":20802,"readyAt":1797321622641},"wood2":{"uses":1,"day":20802,"readyAt":1797321629552},"herb1":{"uses":1,"day":20802,"readyAt":1797321816656},"mushroom1":{"uses":1,"day":20802,"readyAt":1797321787903},"herb2":{"uses":1,"day":20802,"readyAt":1797321861754},"herb3":{"uses":1,"day":20802,"readyAt":1797321863850},"mushroom2":{"uses":1,"day":20802,"readyAt":1797321836427},"mushroom3":{"uses":1,"day":20802,"readyAt":1797321839578},"herb4":{"uses":1,"day":20802,"readyAt":1797321951730},"herb5":{"uses":1,"day":20802,"readyAt":1797321957057},"mushroom4":{"uses":1,"day":20802,"readyAt":1797321934913},"mushroom5":{"uses":1,"day":20802,"readyAt":1797321937249}},
      "gathered": ["wood1","stone1","stone2","wood2","herb4","herb5","mushroom4","mushroom5"],
      "logMoved": true,
      "trailOpen": false,
      "bird": "away",
      "bed": {"x":1185,"y":4714},
      "crop": {"plantedAt":1797321866951,"readyAt":1797321956951},
      "gardenLevel": 0,
      "planted": true,
      "harvested": false,
      "harvests": 0,
      "orders": 2,
      "brew": [],
      "brewing": null,
      "mortar": false,
      "dryer": false,
      "lanternLit": false,
      "lanternShade": false,
      "settlement": null,
      "daily": {"lastDay":null,"streak":0},
      "extra": null,
      "extraSold": 0,
      "extraDays": {"P":null,"S":null},
      "free": {"upgrades":{"bed":true,"mortar":false,"dryer":false,"growth":false,"pot":false,"hearth":false,"tk":false,"fire":false},"sold":{"P":2,"A":0,"B":0,"S":0,"F":0,"T":0},"legacy":null,"trials":{"tk":0,"fire":0},"turns":{},"premium":{},"accepted":[],"tracked":null,"dailyHeld":null,"dailySold":null,"oldPot":false,"prepaid":null,"brewSeq":2,"knifeUses":0,"spoonUses":0,"picked":8,"cut":false,"pathReward":false,"deliveryReward":false,"chapter":{"done":["agafya","veda"],"rune":0},"adventure":{"started":true,"stones":["crescent","star","spiral"],"flames":["right","left","center"],"fox":true,"sensed":true,"claimed":true}},
      "springOpen": false
    },
    preFree: {
      "version": 1,
      "now": 1797321660167,
      "history": [
        {"type":"SELECT","now":1797321610081,"hero":"warlock"},
        {"type":"INTRO","now":1797321612764},
        {"type":"CLEAN","now":1797321614333,"id":"cobweb"},
        {"type":"CLEAN","now":1797321616591,"id":"rubbish"},
        {"type":"CLEAN","now":1797321618033,"id":"broom"},
        {"type":"GATHER","now":1797321621008,"id":"wood1"},
        {"type":"GATHER","now":1797321621568,"id":"stone1"},
        {"type":"GATHER","now":1797321622641,"id":"stone2"},
        {"type":"REPAIR","now":1797321625551,"target":"hearth"},
        {"type":"CAST","now":1797321626076,"target":"hearth","spell":"fire"},
        {"type":"GATHER","now":1797321629552,"id":"wood2"},
        {"type":"REPAIR","now":1797321632965,"target":"cauldron"},
        {"type":"GORAN","now":1797321635081},
        {"type":"GATHER","now":1797321636656,"id":"herb1"},
        {"type":"CAST","now":1797321637027,"target":"log","spell":"telekinesis"},
        {"type":"GATHER","now":1797321637903,"id":"mushroom1"},
        {"type":"ADD","now":1797321640796,"item":"herb","orderId":"help"},
        {"type":"ADD","now":1797321640882,"item":"mushroom","orderId":"help"},
        {"type":"BREW","now":1797321640940,"orderId":"help"},
        {"type":"COLLECT","now":1797321660167,"orderId":"help"}
      ],
      "stage": "heal",
      "hero": "warlock",
      "cleaned": ["cobweb","rubbish","broom"],
      "hearthRepaired": true,
      "hearthLit": true,
      "potLevel": 1,
      "coins": 0,
      "sapphires": 0,
      "xp": 20,
      "magic": {"fire":1,"telekinesis":1},
      "cat": {"talked":false,"petted":false,"heat":false},
      "bellows": false,
      "village": {},
      "inventory": {"wood":0,"stone":0,"herb":0,"mushroom":0,"dust":1,"resin":0,"rare":0,"potion":1,"coating":0,"lantern":0},
      "nodes": {"wood1":{"uses":1,"day":20802,"readyAt":1797321621008},"stone1":{"uses":1,"day":20802,"readyAt":1797321621568},"stone2":{"uses":1,"day":20802,"readyAt":1797321622641},"wood2":{"uses":1,"day":20802,"readyAt":1797321629552},"herb1":{"uses":1,"day":20802,"readyAt":1797321816656},"mushroom1":{"uses":1,"day":20802,"readyAt":1797321787903}},
      "gathered": ["wood1","stone1","stone2","wood2","herb1","mushroom1"],
      "logMoved": true,
      "trailOpen": false,
      "bird": "injured",
      "bed": null,
      "crop": null,
      "gardenLevel": 0,
      "planted": false,
      "harvested": false,
      "harvests": 0,
      "orders": 0,
      "brew": [],
      "brewing": null,
      "mortar": false,
      "dryer": false,
      "lanternLit": false,
      "lanternShade": false,
      "settlement": null,
      "daily": {"lastDay":null,"streak":0},
      "extra": null,
      "extraSold": 0,
      "extraDays": {"P":null,"S":null}
    }
  },
  protected: {
    "koldovstvo.economy.alpha.settings": "untouched:koldovstvo.economy.alpha.settings",
    "koldovstvo.economy.alpha.v1.trial": "{\"version\":1,\"now\":1797321604981,\"history\":[{\"type\":\"SELECT\",\"now\":1797321604981,\"hero\":\"warlock\"}],\"stage\":\"expulsion\",\"hero\":\"warlock\",\"cleaned\":[],\"hearthRepaired\":false,\"hearthLit\":false,\"potLevel\":0,\"coins\":0,\"sapphires\":0,\"xp\":0,\"magic\":{\"fire\":1,\"telekinesis\":1},\"cat\":{\"talked\":false,\"petted\":false,\"heat\":false},\"bellows\":false,\"village\":{},\"inventory\":{\"wood\":0,\"stone\":0,\"herb\":0,\"mushroom\":0,\"dust\":0,\"resin\":0,\"rare\":0,\"potion\":0,\"coating\":0,\"lantern\":0},\"nodes\":{},\"gathered\":[],\"logMoved\":false,\"trailOpen\":false,\"bird\":\"injured\",\"bed\":null,\"crop\":null,\"gardenLevel\":0,\"planted\":false,\"harvested\":false,\"harvests\":0,\"orders\":0,\"brew\":[],\"brewing\":null,\"mortar\":false,\"dryer\":false,\"lanternLit\":false,\"lanternShade\":false,\"settlement\":null,\"daily\":{\"lastDay\":null,\"streak\":0},\"extra\":null,\"extraSold\":0,\"extraDays\":{\"P\":null,\"S\":null}}",
    "koldovstvo.economy.alpha.v1.trial5": "{\"version\":1,\"now\":1797321605898,\"history\":[{\"type\":\"SELECT\",\"now\":1797321605898,\"hero\":\"witch\"}],\"stage\":\"expulsion\",\"hero\":\"witch\",\"cleaned\":[],\"hearthRepaired\":false,\"hearthLit\":false,\"potLevel\":0,\"coins\":0,\"sapphires\":0,\"xp\":0,\"magic\":{\"fire\":1,\"telekinesis\":1},\"cat\":{\"talked\":false,\"petted\":false,\"heat\":false},\"bellows\":false,\"village\":{},\"inventory\":{\"wood\":0,\"stone\":0,\"herb\":0,\"mushroom\":0,\"dust\":0,\"resin\":0,\"rare\":0,\"potion\":0,\"coating\":0,\"lantern\":0},\"nodes\":{},\"gathered\":[],\"logMoved\":false,\"trailOpen\":false,\"bird\":\"injured\",\"bed\":null,\"crop\":null,\"gardenLevel\":0,\"planted\":false,\"harvested\":false,\"harvests\":0,\"orders\":0,\"brew\":[],\"brewing\":null,\"mortar\":false,\"dryer\":false,\"lanternLit\":false,\"lanternShade\":false,\"settlement\":null,\"daily\":{\"lastDay\":null,\"streak\":0},\"extra\":null,\"extraSold\":0,\"extraDays\":{\"P\":null,\"S\":null}}",
    "koldovstvo.economy.alpha.v1.pre-free-v1.trial5": "untouched:koldovstvo.economy.alpha.v1.pre-free-v1.trial5",
    "koldovstvo.economy.alpha.settings.trial5": "untouched:koldovstvo.economy.alpha.settings.trial5",
    "koldovstvo.economy.alpha.v1.pre-free-v1": "untouched:koldovstvo.economy.alpha.v1.pre-free-v1",
    "koldovstvo.economy.alpha.v1": "{\"version\":1,\"now\":1797321604048,\"history\":[{\"type\":\"SELECT\",\"now\":1797321604048,\"hero\":\"witch\"}],\"stage\":\"expulsion\",\"hero\":\"witch\",\"cleaned\":[],\"hearthRepaired\":false,\"hearthLit\":false,\"potLevel\":0,\"coins\":0,\"sapphires\":0,\"xp\":0,\"magic\":{\"fire\":1,\"telekinesis\":1},\"cat\":{\"talked\":false,\"petted\":false,\"heat\":false},\"bellows\":false,\"village\":{},\"inventory\":{\"wood\":0,\"stone\":0,\"herb\":0,\"mushroom\":0,\"dust\":0,\"resin\":0,\"rare\":0,\"potion\":0,\"coating\":0,\"lantern\":0},\"nodes\":{},\"gathered\":[],\"logMoved\":false,\"trailOpen\":false,\"bird\":\"injured\",\"bed\":null,\"crop\":null,\"gardenLevel\":0,\"planted\":false,\"harvested\":false,\"harvests\":0,\"orders\":0,\"brew\":[],\"brewing\":null,\"mortar\":false,\"dryer\":false,\"lanternLit\":false,\"lanternShade\":false,\"settlement\":null,\"daily\":{\"lastDay\":null,\"streak\":0},\"extra\":null,\"extraSold\":0,\"extraDays\":{\"P\":null,\"S\":null}}",
    "koldovstvo.economy.alpha.settings.trial": "untouched:koldovstvo.economy.alpha.settings.trial",
    "koldovstvo.economy.alpha.v1.pre-free-v1.trial": "untouched:koldovstvo.economy.alpha.v1.pre-free-v1.trial",
    "koldovstvo.economy.alpha.v1.trial6": "{\"version\":1,\"now\":1797321608080,\"history\":[{\"type\":\"SELECT\",\"now\":1797321606881,\"hero\":\"warlock\"},{\"type\":\"INTRO\",\"now\":1797321606905}],\"stage\":\"cleanup\",\"hero\":\"warlock\",\"cleaned\":[],\"hearthRepaired\":false,\"hearthLit\":false,\"potLevel\":0,\"coins\":0,\"sapphires\":0,\"xp\":0,\"magic\":{\"fire\":1,\"telekinesis\":1},\"cat\":{\"talked\":false,\"petted\":false,\"heat\":false},\"bellows\":false,\"village\":{},\"inventory\":{\"wood\":0,\"stone\":0,\"herb\":0,\"mushroom\":0,\"dust\":0,\"resin\":0,\"rare\":0,\"potion\":0,\"coating\":0,\"lantern\":0},\"nodes\":{},\"gathered\":[],\"logMoved\":false,\"trailOpen\":false,\"bird\":\"injured\",\"bed\":null,\"crop\":null,\"gardenLevel\":0,\"planted\":false,\"harvested\":false,\"harvests\":0,\"orders\":0,\"brew\":[],\"brewing\":null,\"mortar\":false,\"dryer\":false,\"lanternLit\":false,\"lanternShade\":false,\"settlement\":null,\"daily\":{\"lastDay\":null,\"streak\":0},\"extra\":null,\"extraSold\":0,\"extraDays\":{\"P\":null,\"S\":null}}",
    "koldovstvo.economy.alpha.v1.pre-free-v1.trial6": "untouched:koldovstvo.economy.alpha.v1.pre-free-v1.trial6",
    "koldovstvo.economy.alpha.settings.trial6": "untouched:koldovstvo.economy.alpha.settings.trial6"
  }
};
const saveRoot = 'koldovstvo.economy.alpha.v1', settingsRoot = 'koldovstvo.economy.alpha.settings';
const key = saveRoot + '.trial7', backup = saveRoot + '.pre-familiar-v1.trial7';
const expansionBackup = saveRoot + '.pre-expansion-v1.trial7';
const types = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html; charset=utf-8',
  '.woff':'font/woff', '.woff2':'font/woff2', '.webp':'image/webp', '.png':'image/png', '.ico':'image/x-icon',
  '.svg':'image/svg+xml', '.jpg':'image/jpeg', '.json':'application/json', '.mp3':'audio/mpeg', '.ogg':'audio/ogg' };

assert.ok(sizes.length, 'No matching viewports');
for (const file of ['index.html', 'trial7.html']) await fs.access(path.join(dist, file));
if (shots) await fs.mkdir(shots, { recursive: true });

const server = createServer(async (req, res) => {
  try {
    const requested = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(dist, requested === '/' ? 'index.html' : '.' + requested);
    if (path.relative(dist, file).startsWith('..')) throw Error('Forbidden path');
    const data = await fs.readFile(file);
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)] || 'application/octet-stream',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:",
    }).end(data);
  } catch { res.writeHead(404).end('Not found'); }
});

// No implicit access to game internals. Read the canvas transform as drawn,
// and count only trusted user input on the canvas itself.
function watchWorld() {
  const view = window.familiarProbe = { frame: 0, taps: {} };
  document.addEventListener('pointerdown', e => {
    if (e.isTrusted && e.target.matches('#eco-world canvas')) {
      view.taps[e.pointerType] = 1 + (view.taps[e.pointerType] || 0);
    }
  }, true);
  const ctx = CanvasRenderingContext2D.prototype;
  const draw = ctx.drawImage;
  ctx.drawImage = function (image, ...args) {
    draw.call(this, image, ...args);
    if (this.canvas.parentElement?.id !== 'eco-world') return;
    if (image instanceof HTMLCanvasElement && image.width >= 720 && args.length === 2) {
      const m = this.getTransform();
      Object.assign(view, { x: -m.e / m.a, y: -m.f / m.d, frame: view.frame + 1 });
    }
  };
}

async function play(browser, origin, width, height, hero) {
  const mobile = width < 600;
  const seed = fixture[hero];
  const protectedKeys = {
    ...fixture.protected,
    witch_rpg_auth_v2: 'unrelated-main-profile',
    koldovstvo_next_save_v1: 'unrelated-next-profile',
    [settingsRoot + '.trial7']: JSON.stringify({ music:false, questVisible:true, guideVisible:false, investmentVisible:true }),
    [saveRoot + '.pre-free-v1.trial7']: JSON.stringify(seed.preFree),
  };
  const old = JSON.stringify(seed.save);
  const context = await browser.newContext({
    viewport: { width, height }, hasTouch: mobile, isMobile: mobile, locale: 'ru-RU',
    storageState: { cookies: [], origins: [{ origin, localStorage: Object.entries({ ...protectedKeys, [key]: old })
      .map(([name, value]) => ({ name, value })) }] },
  });
  const errors = [];
  const page = await context.newPage();
  let at = 'boot';
  page.setDefaultTimeout(20000);
  await page.addInitScript(watchWorld);
  await page.addInitScript(watchPhysicalWorld);
  await page.clock.install({ time: new Date(seed.save.now) });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
  page.on('request', r => { if (new URL(r.url()).origin !== origin) errors.push('External resource: ' + r.url()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  const el = selector => page.locator(selector);
  const control = a => el('[data-action="' + a + '"]:visible').last();
  const press = async target => mobile ? target.tap() : target.click();
  const world = el('#eco-world canvas'), modal = el('#eco-modal'), card = modal.locator('.sheet[data-kind="familiar"]');
  const log = (...args) => { if (process.env.ECONOMY_TRACE) console.log(width, at, ...args); };
  const action = async name => {
    at = name; log('press');
    await press(control(name));
    if(name.startsWith('walk-'))await walk.interact(name.slice(5));
    if(name.startsWith('visit-'))await walk.interact(name.slice(6));
  };
  const close = async () => {
    if (await control('close').isVisible()) await action('close');
    await modal.waitFor({ state: 'hidden' });
  };
  const read = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  const walk=physicalWalk(page,{read,mobile});
  const protectedStorage = async () => assert.deepEqual(await page.evaluate(k => Object.fromEntries(
    Object.keys(localStorage).filter(name => name !== k).map(name => [name, localStorage.getItem(name)])), key),
  { ...protectedKeys, [backup]: old, [expansionBackup]:old }, 'An old profile, settings or backup changed');
  const stable = s => {
    const { now, gathered, ...onlyLedger } = s;
    return onlyLedger;
  };
  const recognizable = async () => {
    await el('#eco-app[data-journey="trial7"]').waitFor();
    assert.match(await page.title(), /Колдовство.*Тестовая игра/);
    await world.waitFor();
    assert.match(await el('#eco-alpha').innerText(), /Тест/);
    await control('exp-familiars').waitFor();
    assert.match(await control('exp-familiars').getAttribute('aria-label'), /Капель/);
    assert.equal(await control('start-story').count(), 0, 'Save fell back to new game');
    assert.equal(await el('#eco-coins').innerText(), String((await read()).coins));
    assert.deepEqual(errors, []);
  };
  async function shot(name) {
    await page.waitForTimeout(220);
    const issues = await page.evaluate(() => {
      const bad = [];
      if (document.querySelector('vite-error-overlay, nextjs-portal')) bad.push('framework error');
      if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('horizontal overflow');
      if (/\[object Object\]|undefined|NaN/.test(document.body.innerText)) bad.push('unresolved placeholder');
      const bounds = document.querySelector('#eco-app').getBoundingClientRect();
      for (const b of document.querySelectorAll('.sheet button,#eco-hud button')) {
        const r = b.getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(b).visibility === 'hidden') continue;
        // The portrait button has an intentional absolutely positioned
        // badge ("Тест"). Its decorative overhang isn't clipped text.
        const checkText = b.id !== 'eco-profile';
        if (r.left < bounds.left - 2 || r.right > bounds.right + 2 || checkText && b.scrollWidth > b.clientWidth + 3)
          bad.push('clipped: ' + (b.innerText || b.id));
      }
      for (const img of document.images) {
        if (img.getBoundingClientRect().width && img.complete && !img.naturalWidth) bad.push('missing art: ' + img.src);
      }
      return bad;
    });
    if (shots) await page.screenshot({ path: path.join(shots, width + '-' + name + '.png') });
    assert.deepEqual(issues, [], name);
    assert.deepEqual(errors, [], name);
  }
  async function preserved() {
    const after = await read();
    const before = seed.save;
    // Clocks, regenerating pickups and derived bond metadata may change.
    // The existing economy and exact settled ledger must not.
    for (const field of ['hero', 'stage', 'xp', 'coins', 'sapphires', 'inventory',
      'orders', 'bed', 'crop', 'brewing', 'magic', 'trailOpen', 'springOpen', 'daily']) {
      assert.deepEqual(after[field], before[field], 'Old ' + field + ' was altered');
    }
    const { adventure, ...baselineFree } = before.free;
    const { adventure: nowAdventure, expansion, ...newFree } = after.free;
    assert.deepEqual(newFree, baselineFree);
    assert.ok(expansion?.storage);
    assert.deepEqual(after.history.slice(0,-1),before.history);
    assert.equal(after.history.at(-1).type,'EXPANSION_START');
    for (const field of Object.keys(adventure)) assert.deepEqual(nowAdventure[field], adventure[field], field);
    assert.equal(after.history.filter(a => a.type === 'FOX_CACHE').length, 1);
    assert.equal(after.familiarRevision, 1);
    await protectedStorage();
  }
  async function reload() {
    const before = await read();
    await page.reload();
    await recognizable();
    assert.deepEqual(stable(await read()), stable(before), 'Reload changed durable progress');
    await protectedStorage();
  }
  async function event(before, type) {
    const n = before.history.length;
    await page.waitForFunction(([k,n]) => JSON.parse(localStorage.getItem(k)).history.length > n, [key,n]);
    const now = await read();
    assert.deepEqual(now.history.slice(n).map(a => a.type), [type], 'Wrong or duplicate event at ' + at);
    return now;
  }
  async function transact(name, type) {
    const s = await read();
    await action(name);
    return event(s, type);
  }
  async function noWrite(before) {
    await page.waitForTimeout(260);
    assert.deepEqual(stable(await read()), stable(before), 'Unconfirmed action mutated save at ' + at);
  }
  async function until(deadline) {
    const a = await page.evaluate(() => Date.now());
    if (deadline > a) await page.clock.setSystemTime(deadline + 120);
    await page.waitForTimeout(820);
  }
  async function openFamiliar() {
    if (!await card.isVisible()) {
      await close();
      await action('exp-familiars');
      await action('exp-pet-kapel');
      await card.waitFor();
    }
    assert.match(await card.innerText(), /Капель/);
  }
  async function checkBond(current, next) {
    await openFamiliar();
    const text = await card.innerText();
    assert.match(text, new RegExp('(?:^|\\D)' + current + '\\s*[/из]+\\s*' + next + '(?:\\D|$)'));
  }
  async function future() {
    const before = await read();
    await action('fox-tiers');
    const sheet = modal.locator('.sheet[data-kind="familiar-tiers"]');
    await sheet.waitFor();
    for (const [tier, xp, coins] of [[3,75,250],[4,250,850],[5,700,2500]]) {
      const rows = sheet.locator('[data-familiar-tier="' + tier + '"]');
      assert.ok(await rows.count(), 'Future rank is missing: ' + tier);
      const row = rows.first(), text = (await row.innerText()).replace(/[\s\u00a0]/g, ' ');
      assert.match(text, /разработке|следующих обновлениях/i);
      assert.match(text, new RegExp('(?:^|\\D)' + xp + '(?:\\D|$)'));
      assert.ok(text.includes(String(coins)) || text.includes(String(coins).replace(/(\d)(?=(\d{3})+$)/g, '$1 ')), text);
      assert.equal(await row.locator('button:enabled').count(), 0, 'Future rank can be purchased');
    }
    await sheet.locator('[data-familiar-tier="3"]').scrollIntoViewIfNeeded();
    await noWrite(before);
    await shot('future-tiers');
    await openFamiliar();
  }
  async function source(item, id, type, spell) {
    await action('bag');
    if (!await control('item-' + item).isVisible())
      await press(modal.locator('summary').filter({ hasText:'Где найти' }));
    await action('item-' + item);
    const before = await read();
    if (before.nodes[id]?.readyAt) await until(before.nodes[id].readyAt);
    if (spell) {
      await press(control('walk-' + id)); // mark-only inventory shortcut
      await walk.approach(id);
      await action('palette'); await action('spell-' + spell);
      await walk.interact(id);
    } else await action('walk-' + id);
    const s = await event(before, type);
    assert.equal(s.history.at(-1)[type === 'CAST' ? 'target' : 'id'], id);
    assert.equal(s.inventory[item], (before.inventory[item] || 0) + 1);
    await close();
  }
  async function gather(item, amount) {
    const max = item === 'herb' ? 5 : 6;
    while ((await read()).inventory[item] < amount) {
      const s = await read();
      const ids = Array.from({ length: max }, (_, i) => item + (i + 1));
      const [id] = ids.sort((a,b) => (s.nodes[a]?.readyAt ?? 0) - (s.nodes[b]?.readyAt ?? 0));
      await source(item, id, 'GATHER');
    }
  }
  async function go(dest) {
    if (!await control('walk-' + dest).isVisible()) {
      await action('homestead');
      await action(dest === 'bed' ? 'home-garden' : 'home-brew');
    }
    await action('walk-' + dest);
  }
  async function buy(branch, item, amount) {
    await gather(item, amount);
    await openFamiliar();
    const button = control('fox-upgrade-' + branch);
    await button.waitFor();
    assert.ok(await button.isEnabled(), 'Eligible ability cannot be upgraded: ' + branch);
    const price = await card.locator('[data-familiar-branch="' + branch + '"] .familiar-cost').innerText();
    assert.match(price, /50\s*монет/);
    assert.match(price, item === 'herb' ? /2\s+лунной травы/ : /1\s+лесной гриб/);
    const before = await read();
    const after = await transact('fox-upgrade-' + branch, 'FOX_UPGRADE');
    assert.equal(after.history.at(-1).id, branch);
    assert.deepEqual(after.inventory, { ...before.inventory, [item]: before.inventory[item] - amount });
    assert.deepEqual([after.coins, after.xp, after.sapphires, after.crop],
      [before.coins - 50, before.xp, before.sapphires, before.crop]);
    assert.equal(after.free.adventure.familiar.levels[branch], 2);
    await openFamiliar();
    assert.ok(!await button.count() || await button.isDisabled(), 'Same upgrade offered twice');
    await noWrite(after);
    await shot('upgrade-' + branch);
    await close();
  }
  async function payOrder(index) {
    const order = 'job-P-' + index;
    await action('village');
    await action(order);
    const visit = await modal.locator('[data-action^="visit-"]').first().getAttribute('data-action');
    await transact('accept', 'FREE_ACCEPT');
    await close();
    await gather('herb', 2);
    await gather('mushroom', 2);
    await go('cauldron');
    await action('formula-P');
    const start = await transact('cook-P', 'FREE_BREW');
    await close();
    await until(start.brewing.readyAt);
    await go('cauldron');
    await transact('collect', 'COLLECT');
    await close();
    await action('book'); await action(order); await action(visit);
    await modal.locator('.sheet[data-kind^="client"]').waitFor();
    if (await control(order).isVisible()) await action(order);
    const before = await read();
    const result = await transact('hand-in', 'FREE_SELL');
    assert.equal(result.history.at(-1).orderId, order);
    assert.equal(result.coins, before.coins + 40);
    assert.equal(result.orders, before.orders + 1);
    assert.equal(result.xp, before.xp + 10);
    await close();
  }
  async function worldTap(obj) {
    at = 'world-' + obj.id;
    log('tap');
    const p = await page.evaluate(({ x, y }) => {
      const canvas = document.querySelector('#eco-world canvas');
      const box = canvas.getBoundingClientRect(), view = window.familiarProbe;
      const xx = Math.round(box.x + (x - view.x) * box.width / 720);
      const yy = Math.round(box.y + (y - view.y) * box.width / 720);
      const top = document.elementFromPoint(xx, yy);
      return { x:xx, y:yy, clear:top === canvas, blocker:top?.outerHTML.slice(0,100) };
    }, { x: obj.x, y: obj.y - obj.h / 2 });
    assert.ok(p.clear, [at, 'tap blocked', p.x, p.y, p.blocker].join(' '));
    if (mobile) await page.touchscreen.tap(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
  }
  async function bless() {
    await go('bed');
    const before = await read(), after = await transact('fox-bless', 'FOX_BLESS');
    const when = after.history.at(-1).now;
    assert.ok(before.crop.readyAt > when);
    assert.deepEqual(after.crop, { ...before.crop, blessed:true,
      readyAt: when + Math.ceil((before.crop.readyAt - when) * 4 / 5) });
    assert.deepEqual(after.inventory, before.inventory);
    assert.equal(after.coins, before.coins);
    await close();
    await reload();
    await go('bed');
    await modal.locator('.sheet[data-kind="bed"]').waitFor();
    assert.ok(!await control('fox-bless').count() || await control('fox-bless').isDisabled());
    await noWrite(after);
    await shot('garden-blessed-' + after.harvests);
    await close();
    return after;
  }
  async function enterWater() {
    await openFamiliar();
    await action('fox-water');
    await walk.interact(waterPool.id);
    await modal.locator('.sheet[data-kind="familiar-water"]').waitFor();
  }
  const rejectedChoice = async (choice) => {
    const before = await read();
    await action('fox-water-choice-' + choice);
    await noWrite(before);
    assert.match(await modal.innerText(), /Ил поднялся|Пустая оболочка/i);
  };
  async function waterTrial() {
    await enterWater();
    const before = await read();
    await rejectedChoice('stir-silt');
    const first = await transact('fox-water-choice-free-reeds', 'FOX_WATER');
    assert.equal(first.free.adventure.familiar.waterStep, 1);
    assert.deepEqual(first.inventory, before.inventory);
    await reload();
    await enterWater();
    await rejectedChoice('grab-bud');
    const second = await transact('fox-water-choice-follow-ripple', 'FOX_WATER');
    assert.equal(second.free.adventure.familiar.waterStep, 2);
    assert.deepEqual(second.inventory, before.inventory, 'Winning auto-collected a plant');
    assert.equal(second.xp, before.xp);
    assert.equal(second.coins, before.coins);
    await shot('water-solved');
    await close();
    await worldTap(waterPool);
    const result = await transact('fox-water-harvest', 'FOX_WATER_HARVEST');
    assert.deepEqual(result.inventory, { ...second.inventory, waterlily:1 });
    assert.equal(result.nodes['water-pool'].readyAt - result.history.at(-1).now, 480000);
    assert.equal(result.coins, before.coins);
    await close();
    await reload();
    await enterWater();
    assert.ok(!await control('fox-water-harvest').count() || await control('fox-water-harvest').isDisabled());
    await noWrite(result);
    await shot('water-regrowth');
    await close();
  }
  async function secondCache() {
    await openFamiliar();
    const before = await read();
    const sensed = await transact('fox-sense2', 'FOX_SENSE2');
    assert.equal(sensed.free.adventure.familiar.cache2Sensed, true);
    assert.equal(!!sensed.free.adventure.familiar.cache2Claimed, false);
    assert.deepEqual(sensed.inventory, before.inventory);
    assert.equal(sensed.coins, before.coins);
    // Closing animates the old sheet for 145 ms; don't mistake that outgoing
    // sheet for the current card after applying the ability.
    await modal.waitFor({ state: 'hidden' });
    await openFamiliar();
    const arrival = await read();
    await action('fox-find-cache2');
    // Focus shows the landmark but must neither walk there nor open it.
    await walk.approach(foxCache2.id);
    await page.waitForFunction(({ x, y, approach }) => {
      const c = document.querySelector('#eco-world canvas'), view = window.familiarProbe;
      const r = c.getBoundingClientRect();
      return view.frame && Math.abs(view.x + 360 - (x + approach[0])) < 100 &&
        Math.abs(view.y + r.height * 720 * .62 / r.width - (y + approach[1])) < 160;
    }, foxCache2);
    await noWrite(arrival);
    await shot('cache-revealed');
    await worldTap(foxCache2);
    const found = await event(sensed, 'FOX_CACHE2');
    assert.equal(found.free.adventure.familiar.cache2Claimed, true);
    assert.deepEqual(found.inventory, { ...sensed.inventory, dust:sensed.inventory.dust + 1,
      resin:sensed.inventory.resin + 1 });
    assert.equal(found.coins, sensed.coins);
    assert.equal(found.xp, sensed.xp);
    const touchOrMouse = mobile ? 'touch' : 'mouse';
    assert.ok(await page.evaluate(p => (window.familiarProbe.taps[p] || 0) >= 1, touchOrMouse),
      'Cache was not opened with trusted canvas input');
    await shot('cache-collected');
    await close();
    await worldTap(foxCache2);
    await noWrite(found);
    await reload();
    await openFamiliar();
    for (const action of ['fox-sense2','fox-find-cache2']) {
      const button = control(action);
      assert.ok(!await button.count() || await button.isDisabled());
    }
    await noWrite(found);
    await close();
    return found;
  }

  try {
    for (const location of ['/trial7.html','/','/index.html','/?journey=trial7']) {
      at = 'restore-' + location;
      await page.goto(origin + location);
      if (location === '/trial7.html') await page.waitForURL(origin + '/?journey=trial7');
      await recognizable();
      await preserved();
    }
    await checkBond(10, 15);
    for (const branch of ['garden','water','sense']) assert.ok(await control('fox-upgrade-' + branch).isDisabled());
    assert.equal(await control('fox-sense2').count(), 0, 'Second cache is available at rank I');
    const beforeSense1 = await read();
    await action('fox-sense');
    assert.match(await el('#eco-toast').innerText(), /пыль/);
    await noWrite(beforeSense1);
    await close();
    await source('dust','dust1','CAST','telekinesis');
    await checkBond(15, 75);
    await future();
    await shot('rank-II-available');
    await close();
    await buy('garden','herb',2);
    await openFamiliar();
    for (const branch of ['water','sense']) {
      assert.ok(await control('fox-upgrade-' + branch).isDisabled());
      assert.match(await card.locator('[data-familiar-branch="' + branch + '"]').innerText(), /не хватает монет/i);
    }
    await close();
    const firstCrop = await bless();
    await until(firstCrop.crop.readyAt);
    await go('bed');
    const harvested = await transact('harvest','HARVEST');
    assert.equal(harvested.inventory.herb, firstCrop.inventory.herb + 2);
    assert.equal(harvested.crop, null);
    await close();
    await go('bed');
    const replanted = await transact('plant','PLANT');
    assert.ok(!replanted.crop.blessed);
    await close();
    await bless();

    await payOrder(0);
    await buy('water','mushroom',1);
    await waterTrial();
    await action('bag');
    await action('item-waterlily');
    const beforeTrade = await read();
    await action('raw-waterlily');
    const traded = await transact('trade-confirm','FREE_RAW');
    assert.equal(traded.coins, beforeTrade.coins + 22);
    assert.equal(traded.inventory.waterlily, 0);
    await close();

    await payOrder(1);
    await buy('sense','herb',2);
    const final = await secondCache();
    assert.deepEqual(final.free.adventure.familiar.levels, { garden:2, water:2, sense:2 });
    assert.equal(final.history.filter(a => a.type === 'FOX_CACHE').length, 1);
    const counts = { FOX_UPGRADE:3, FOX_BLESS:2, FOX_WATER:2, FOX_WATER_HARVEST:1, FOX_SENSE2:1, FOX_CACHE2:1 };
    for (const [type, count] of Object.entries(counts)) assert.equal(final.history.filter(a => a.type === type).length, count, type);
    // Existing currency, familiar and latest chapter survive both entry URLs.
    await page.goto(origin + '/trial7.html');
    await page.waitForURL(origin + '/?journey=trial7');
    await recognizable();
    assert.deepEqual(stable(await read()), stable(final));
    await openFamiliar();
    await future();
    await shot('persisted');
    const input = mobile ? 'touch' : 'mouse';
    // The last page still renders the actual world after following the old URL.
    await close();
    await page.evaluate(() => { if (!window.familiarProbe.frame) throw Error('No world is drawing'); });
    await protectedStorage();
    assert.equal(await el('.sheet[data-kind="reset"]').count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS', width, height, hero, input, 'state restored; 3 upgrades, both caches, water challenge, repeatable garden');
  } catch (e) {
    if (shots) await page.screenshot({ path:path.join(shots,width+'-failure.png') }).catch(() => {});
    console.error('FAIL', width, at, errors, e.message, await el('body').innerText().catch(() => ''));
    throw e;
  } finally { await context.close(); }
}

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || process.env.CHROME_PATH });
  const results = await Promise.allSettled(sizes.map(args => play(browser, origin, ...args)));
  for (const result of results) if (result.status === 'rejected') { console.error(result.reason); process.exitCode = 1; }
} finally {
  await browser?.close();
  server.close();
}
