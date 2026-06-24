const { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } = require("fs");
const { dirname } = require("path");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

class JsonBackedRepository {
  constructor({ dataFile, fallback, fromStored, toStored, label }) {
    this.dataFile = dataFile;
    this.fallback = fallback;
    this.fromStored = fromStored || ((value) => value);
    this.toStored = toStored || ((value) => value);
    this.label = label || dataFile;
  }

  defaultValue() {
    return clone(this.fallback);
  }

  load() {
    try {
      if (!existsSync(this.dataFile)) return this.fromStored(this.defaultValue());
      const parsed = JSON.parse(readFileSync(this.dataFile, "utf8"));
      return this.fromStored(parsed);
    } catch (error) {
      console.error(`[persist] Failed to load ${this.label}, starting fresh:`, error.message);
      return this.fromStored(this.defaultValue());
    }
  }

  save(value) {
    try {
      mkdirSync(dirname(this.dataFile), { recursive: true });
      const stored = this.toStored(value);
      const tmpPath = `${this.dataFile}.tmp`;
      writeFileSync(tmpPath, JSON.stringify(stored, null, 2), "utf8");
      renameSync(tmpPath, this.dataFile);
      return true;
    } catch (error) {
      console.error(`[persist] save error for ${this.label}:`, error.message);
      return false;
    }
  }
}

module.exports = {
  JsonBackedRepository,
  clone,
};
