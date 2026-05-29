const fs = require('fs');
const log = [];

function capture(msg) {
  log.push(msg);
  process.stdout.write(msg + '\n');
}

// Run the test inline
async function main() {
  capture("========== 测试: 模块导入验证 ==========");
  
  // Test skillTypes
  try {
    const sk = await import('../src/config/skillTypes.js');
    capture(`✅ StatusEffectType: ${Object.keys(sk.StatusEffectType).length} keys — ${Object.keys(sk.StatusEffectType).join(',')}`);
    capture(`✅ RoleType: ${Object.keys(sk.RoleType).length} keys`);
    capture(`✅ SkillType: ${Object.keys(sk.SkillType).length} keys`);
    capture(`✅ TargetType: ${Object.keys(sk.TargetType).length} keys`);
    capture(`✅ PassiveTrigger: ${Object.keys(sk.PassiveTrigger).length} keys`);
  } catch (e) {
    capture(`❌ skillTypes import FAILED: ${e.message}`);
  }

  // Test statusEffects
  try {
    const se = await import('../src/systems/statusEffects.js');
    capture(`✅ statusEffects: ${Object.keys(se).join(', ')}`);
    
    const stun = se.createEffect('stun', { remaining: 2 });
    capture(`✅ createEffect(stun): type=${stun.type}, remaining=${stun.remaining}`);
    
    const unit = { id: 'test', name: 'Test', hp: 100, maxHp: 100, atk: 50, def: 10, speed: 10, statusEffects: [] };
    se.applyStatus(unit, stun);
    const pre = se.processPreAction(unit);
    capture(`✅ STUN preAction: skipAction=${pre.skipAction}`);
  } catch (e) {
    capture(`❌ statusEffects FAILED: ${e.message}`);
  }

  // Test roles
  try {
    const r = await import('../src/systems/roles.js');
    capture(`✅ classifyRole('爆发输出')=${r.classifyRole('爆发输出')}`);
    capture(`✅ classifyRole('坦克/输出')=${r.classifyRole('坦克/输出')}`);
    capture(`✅ classifyRole('指挥/辅助')=${r.classifyRole('指挥/辅助')}`);
    capture(`✅ classifyRole('法术输出')=${r.classifyRole('法术输出')}`);
  } catch (e) {
    capture(`❌ roles FAILED: ${e.message}`);
  }

  // Test combat.js
  try {
    const c = await import('../src/systems/combat.js');
    capture(`✅ combat.js OK: runTurnBasedBattle, calculatePower`);
    const pwr = c.calculatePower({ atk: 100, hp: 500, level: 10 });
    capture(`✅ calculatePower: ${pwr}`);
  } catch (e) {
    capture(`❌ combat.js FAILED: ${e.message}`);
  }

  // Test battle.js — the critical regression
  try {
    const b = await import('../src/systems/battle.js');
    capture(`✅ battle.js import OK`);
    
    // Verify enemyUnit fix: read source
    const src = fs.readFileSync('src/systems/battle.js', 'utf-8');
    const lines = src.split('\n');
    let declLine = -1, useLine = -1;
    for (let i = 0; i < lines.length; i++) {
      if (declLine < 0 && lines[i].includes('const enemyUnit = combat.enemy')) declLine = i + 1;
      if (useLine < 0 && declLine > 0 && lines[i].includes('enemyUnit') && !lines[i].trim().startsWith('//') && !lines[i].includes('const enemyUnit')) {
        useLine = i + 1;
        break;
      }
    }
    // Find first use after declaration
    for (let i = declLine; i < lines.length; i++) {
      if (lines[i].includes('enemyUnit') && !lines[i].includes('const enemyUnit') && !lines[i].trim().startsWith('//')) {
        useLine = i + 1;
        break;
      }
    }
    if (declLine > 0 && useLine > 0 && declLine <= useLine) {
      capture(`✅ enemyUnit fix verified: declared at L${declLine}, first use at L${useLine}`);
    } else {
      capture(`❌ enemyUnit ordering issue: decl=L${declLine}, use=L${useLine}`);
    }

    // Try generating enemies (safe function)
    const enemies = b.generateStageEnemies(1);
    capture(`✅ generateStageEnemies(1): ${enemies.length} enemies`);
  } catch (e) {
    capture(`❌ battle.js FAILED: ${e.message}\n${e.stack}`);
  }

  capture("\n========== 测试完成 ==========");
  
  // Write to file as backup
  fs.writeFileSync('tests/regression_result.txt', log.join('\n'), 'utf-8');
}

main().catch(e => {
  capture(`FATAL: ${e.message}\n${e.stack}`);
  fs.writeFileSync('tests/regression_result.txt', log.join('\n'), 'utf-8');
  process.exit(1);
});
