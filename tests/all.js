// テストの一覧。新しいテストファイルを作ったらここに足す
export const files = ["./rng.test.js", "./config.test.js", "./names.test.js", "./look.test.js", "./people.test.js", "./svgBridge.test.js", "./scene.test.js", "./paperArt.test.js", "./sfx.test.js", "./fieldMini.test.js", "./fx.test.js", "./sheet.test.js", "./peek.test.js", "./pitchView.test.js", "./league.test.js", "./hero.test.js", "./career.test.js", "./save.test.js", "./live.test.js", "./skills.test.js", "./events.test.js", "./money.test.js", "./retire.test.js", "./pitches.test.js", "./pitcher.test.js", "./pitcher-career.test.js", "./life.test.js", "./family.test.js", "./scandal.test.js", "./batch.test.js", "./goals.test.js", "./rivals.test.js", "./dilemmas.test.js", "./doctor.test.js", "./captain.test.js", "./mountainCamp.test.js", "./encounters.test.js", "./intl.test.js", "./items.test.js", "./pitchcall.test.js", "./pitcher-n5.test.js", "./pitcher-n6.test.js", "./realdata.test.js", "./mates.test.js", "./forte.test.js", "./expDisplay.test.js", "./phase3.test.js", "./outing.test.js", "./twoway.test.js", "./interview.test.js", "./records.test.js", "./posBattle.test.js", "./achievements.test.js", "./injuryTreatment.test.js", "./managers.test.js", "./album.test.js", "./legacy.test.js", "./teamEvents.test.js", "./disciple.test.js"];

/** すべて実行して { passed, failed, lines } を返す */
export async function runAll(base = import.meta.url) {
  let passed = 0, failed = 0;
  const lines = [];
  for (const f of files) {
    const { tests } = await import(new URL(f, base).href);
    for (const [name, fn] of Object.entries(tests)) {
      try {
        await fn();
        passed++;
        lines.push(`✓ ${f.replace("./", "")} ${name}`);
      } catch (e) {
        failed++;
        lines.push(`✗ ${f.replace("./", "")} ${name}\n    ${e.message}`);
      }
    }
  }
  return { passed, failed, lines };
}
