// 水浒好汉传 — PVP 竞技场客户端网络调用
import { networkClient } from "./network.js";

/**
 * 设置防守阵容
 * @param {Array} heroes — 防守好汉 ID 列表
 */
export async function setDefense(heroes) {
  const result = await networkClient.requestWithRetry("/api/pvp/defense", {
    method: "POST",
    body: { heroes },
  });
  return result.data;
}

/**
 * 获取当前防守阵容
 */
export async function getDefense() {
  const result = await networkClient.requestWithRetry("/api/pvp/defense", {
    method: "GET",
  });
  return result.data;
}

/**
 * 寻找匹配对手
 */
export async function findMatch() {
  const result = await networkClient.requestWithRetry("/api/pvp/match", {
    method: "GET",
  });
  return result.data;
}

/**
 * 发起对战
 * @param {Array} attacker — 攻击方好汉列表
 * @param {string} defenderId — 防守方 ID
 */
export async function startBattle(attacker, defenderId) {
  const result = await networkClient.requestWithRetry("/api/pvp/battle", {
    method: "POST",
    body: { attacker, defenderId },
  });
  return result.data;
}

/**
 * 获取战报历史
 */
export async function getHistory() {
  const result = await networkClient.requestWithRetry("/api/pvp/history", {
    method: "GET",
  });
  return result.data;
}

/**
 * 获取竞技场排行榜
 */
export async function getRanking() {
  const result = await networkClient.requestWithRetry("/api/pvp/ranking", {
    method: "GET",
  });
  return result.data;
}
