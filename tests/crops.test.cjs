"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const context = vm.createContext({});
vm.runInContext(readFileSync(join(__dirname, "..", "i18n.js"), "utf8"), context);
const { cropName } = context.PlanetI18n;

test("all 17 crops and five grades translate in both directions across the market languages", () => {
  const locales = ["ko-kr", "en-us", "ja-jp", "zh-cn", "zh-tw"];
  const crops = [
    ["토마토", "Tomato", "トマト", "番茄", "番茄"],
    ["밀", "Wheat", "小麦", "小麦", "小麥"],
    ["멜론", "Melon", "メロン", "甜瓜", "甜瓜"],
    ["고추", "Pepper", "トウガラシ", "辣椒", "辣椒"],
    ["벼", "Rice", "イネ", "水稻", "水稻"],
    ["패션프루트", "Passion Fruit", "パッションフルーツ", "百香果", "百香果"],
    ["감자", "Potato", "ジャガイモ", "土豆", "馬鈴薯"],
    ["파인애플", "Pineapple", "パイナップル", "菠萝", "鳳梨"],
    ["양배추", "Cabbage", "キャベツ", "卷心菜", "高麗菜"],
    ["옥수수", "Corn", "トウモロコシ", "玉米", "玉米"],
    ["딸기", "Strawberry", "イチゴ", "草莓", "草莓"],
    ["오이", "Cucumber", "キュウリ", "黄瓜", "小黃瓜"],
    ["당근", "Carrot", "ニンジン", "胡萝卜", "胡蘿蔔"],
    ["가지", "Eggplant", "ナス", "茄子", "茄子"],
    ["마늘", "Garlic", "ニンニク", "大蒜", "大蒜"],
    ["용과", "Dragon Fruit", "ドラゴンフルーツ", "火龙果", "火龍果"],
    ["블루베리", "Blueberry", "ブルーベリー", "蓝莓", "藍莓"],
  ];
  const prefixes = [
    ["", "", "", "", ""],
    ["비실한 ", "Stunted ", "小さな", "瘦小", "瘦小"],
    ["특이한 ", "Strange ", "変わった", "奇异", "奇異"],
    ["풍성한 ", "Plump ", "大きな", "丰硕", "豐碩"],
    ["환상의 ", "Dreamcrown ", "夢幻の王様", "梦幻果王", "夢幻果王"],
  ];
  for (const bases of crops) {
    for (const grade of prefixes) {
      const labels = bases.map((base, i) => grade[i] + base);
      if (labels[1] === "Dreamcrown Melon") labels[0] = "환상 멜론";
      for (const source of labels) {
        for (const [i, locale] of locales.entries()) {
          assert.equal(cropName(locale, source), labels[i], source + " → " + locale);
        }
      }
    }
  }
});

test("recognizes alternate spellings and leaves unknown items intact", () => {
  assert.equal(cropName("en-US", "환상의 멜론"), "Dreamcrown Melon");
  assert.equal(cropName("ja-JP", "  plump  strawberry "), "大きなイチゴ");
  assert.equal(cropName("zh_Hant", "감자".normalize("NFD")), "馬鈴薯");
  for (const name of ["쌀", "米", "稻米"]) assert.equal(cropName("en-us", name), "Rice");
  for (const name of ["감자 씨앗", "딸기 케이크", "Sweet Potato", "환상의 새 작물"]) {
    assert.equal(cropName("ja-jp", name), name);
  }
});
