// Offline browser regression test of the production assets. Synthetic readings
// and the clock live only in this isolated browser context. Never ship this file.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

function fixture() {
  let now = 1750000000,
    days = 7,
    listener;
  const gpu = "GPU NVIDIA 0000:01:00.0",
    pack = "Battery BAT1";
  const rows = [
    ["System · Memory", "15728640 kB"],
    ["CPU · cpu", "13.2", "%"],
    ["Thermal · Sensor", "50", "°C"],
    [gpu + " · State", "suspended"],
    [gpu + " · Active share", "0", "%"],
    [pack + " · Status", "Discharging"],
    [pack + " · capacity", "54", "%"],
    [pack + " · Health", "73.1", "%"],
    [pack + " · Flow", "9.45", "W"],
    [pack + " · energy_now", "28.99", "Wh"],
    [pack + " · current_now", null, "A"],
    ["Sleep · States", "freeze mem"],
    ["Display · Brightness", "500", "steps"],
    ["App fixture (1) · CPU", "1.22", "%"],
  ].map(([id, value, unit = ""]) => ({
    id,
    value,
    unit,
    status: value == null ? "Unsupported" : "Measured",
    confidence: "High",
    source: "fixture",
    time: now,
    error: null,
  }));
  const record = (time, flow = 9.45) => ({
    time,
    cpu: 13.2,
    brightness: 500,
    [pack + " · Status"]: "Discharging",
    [pack + " · Flow"]: flow,
    [pack + " · energy_now"]: 28.99,
    [gpu + " · State"]: "suspended",
    [gpu + " · Active share"]: 0,
  });
  const log = Array.from({ length: 251 }, (_, i) => record(now - 10 * i));
  const filter = {
    compute: /^(CPU|GPU|Thermal)/,
    battery: /^Battery/,
    apps: /^App /,
    sleep: /^Sleep /,
    experiments: /^(Battery|CPU|Display)/,
    settings: /^$/,
    history: /^$/,
  };
  const emit = () =>
    listener.sink.onmessage({
      time: now,
      rows: rows.filter((r) => (filter[listener.view] ?? /./).test(r.id)),
      missing: 1,
      detailed: true,
    });
  Date.now = () => now * 1000;
  window.fixture = {
    requests: [],
    exports: [],
    fail: "",
    advance(count, flow) {
      for (let i = 0; i < count; i++) {
        now += 10;
        log.unshift(record(now, flow));
      }
      emit();
    },
  };
  window.__TAURI_INTERNALS__ = {
    transformCallback: () => 1,
    invoke: async (cmd, p = {}) => {
      if (cmd === window.fixture.fail) throw Error("Test error");
      if (cmd === "watch") {
        listener = p;
        if (p.view !== "hidden") emit();
        return;
      }
      if (cmd === "recent") {
        const list = log.slice(0, 61).reverse();
        return {
          time: list.map((r) => r.time),
          cpu: list.map((r) => r.cpu),
          gpu: { [gpu]: list.map(() => 0) },
        };
      }
      if (cmd === "history") {
        window.fixture.requests.push(p);
        days = p.days ?? days;
        const list = p.settingsOnly
          ? []
          : log.filter(
              (r) => r.time < (p.before ?? Infinity) && r.time > (p.after ?? 0),
            );
        return {
          days,
          more: list.length > 120,
          entries: list.slice(0, 120).map((r) => JSON.stringify(r)),
        };
      }
      if (cmd === "export_report") {
        window.fixture.exports.push(p);
        return "test." + p.format;
      }
      throw Error("Unexpected IPC command " + cmd);
    },
  };
}

const browser = await chromium.launch({
  args: ["--disable-gpu"],
  executablePath: process.env.CHROME_PATH || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1080, height: 740 },
    colorScheme: "dark",
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.route("**/*", async (route) => {
    const { origin, pathname } = new URL(route.request().url());
    if (
      origin !== "http://powerlens.test" ||
      !/^\/(index\.html|assets\/[\w.-]+)$/.test(pathname)
    ) {
      errors.push("Unexpected request " + pathname);
      return route.abort();
    }
    return route.fulfill({ path: resolve("dist" + pathname) });
  });
  await page.addInitScript(fixture);
  await page.goto("http://powerlens.test/index.html");
  await page.locator(".device").waitFor();
  await page.evaluate(() => document.fonts.ready);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const nav = async (name) => {
    if (await button("Navigation").isVisible())
      await button("Navigation").click();
    await page
      .locator("nav")
      .getByRole("button", { name, exact: true })
      .click();
    await page.getByRole("heading", { level: 1, name, exact: true }).waitFor();
    await page.locator(".clock").waitFor({ state: "attached" });
  };
  async function probe(name) {
    const slider = page.getByRole("slider", { name });
    await slider.press("Home");
    assert.equal(await slider.getAttribute("aria-valuenow"), "1");
    await slider.press("ArrowRight");
    assert.equal(await slider.getAttribute("aria-valuenow"), "2");
    await slider.press("End");
    assert.equal(
      await slider.getAttribute("aria-valuenow"),
      await slider.getAttribute("aria-valuemax"),
    );
    await slider.press("Escape");
    assert.equal(await slider.locator(".readout").count(), 0);
  }
  await probe("Inspect CPU samples");
  const cpuProbe = page.getByRole("slider", { name: "Inspect CPU samples" });
  await cpuProbe.press("Home");
  assert.equal(await page.locator(".device .past-share").textContent(), "—");
  await cpuProbe.press("ArrowRight");
  assert.equal(await page.locator(".device .past-share").textContent(), "0%");
  await cpuProbe.press("Escape");
  assert.equal(await page.locator(".past-share").count(), 0);
  await page.locator(".device summary").click();
  await button("View readings").click();
  const search = page.getByLabel("Filter readings");
  assert.match(await search.inputValue(), /GPU NVIDIA/);
  await button("Back to Overview").click();
  await page.locator(".diagnostics .issue-row").first().click();
  await page.locator(".evidence").waitFor();
  await button("Inspect battery").click();
  assert.equal(await search.inputValue(), "Battery BAT1");
  await button("Back to Issues").click();
  await button("Errors 0").click();
  await page.getByText("No current errors").waitFor();
  await button("All 1").click();
  await button("Back to Overview").click();
  await page.locator(".system-heading button").click();
  assert.equal(
    await button("Missing (1)").getAttribute("aria-pressed"),
    "true",
  );
  await page.locator(".readings summary").first().click();
  await page.locator(".source").waitFor();
  await button("All").click();
  await page.keyboard.press("/");
  assert.equal(
    await search.evaluate((el) => el === document.activeElement),
    true,
  );
  await search.fill("no such metric");
  await page.getByText("No matching readings").waitFor();
  await search.press("Escape");
  await page.getByLabel("Reading group").selectOption("GPU");
  assert.equal(await page.locator(".readings summary").count(), 2);
  await nav("Sleep analysis");
  await page.getByText("No sleep intervals on this page").waitFor();
  await nav("History");
  assert.equal(await page.locator(".pager").count(), 1);
  await probe("Inspect processor load samples");
  await button("Older samples").click();
  await button("Older samples").click();
  await page.getByText("11 samples · Newest first").waitFor();
  await button("Newer").click();
  await page.getByText("120 samples · Newest first").waitFor();
  await button("Latest").click();
  await page.locator(".log summary").first().click();
  await page.locator(".detail.event").waitFor();
  await page.evaluate(() => window.fixture.advance(1));
  await page.waitForFunction(
    () => window.fixture.requests.at(-1).after !== undefined,
  );
  assert.equal(await page.locator(".log summary").count(), 120);
  await nav("Battery");
  assert.equal(await page.locator(".pager").count(), 0);
  await nav("Settings");
  await button("light").click();
  await page.waitForFunction(
    () => document.documentElement.dataset.theme === "light",
  );
  await page.getByLabel("History retention").selectOption("3");
  await page.waitForFunction(() => window.fixture.requests.at(-1).days === 3);
  await page.getByLabel("Sampling interval").selectOption("30");
  await page.waitForFunction(() => localStorage.period === "30");
  await page.getByLabel("Sampling interval").selectOption("10");
  await button("system").click();

  await nav("Experiments");
  await button("Record baseline").click();
  await button("Cancel recording").click();
  await button("Record baseline").click();
  await page.locator("progress").waitFor();
  await page.evaluate(() => window.fixture.advance(30));
  await page.getByText("Baseline recorded").waitFor();
  await button("Record after change").click();
  await page.locator("progress").waitFor();
  await page.evaluate(() => window.fixture.advance(30, 8.25));
  await page.getByText("Run comparison").waitFor();
  await page.getByText(/Matched by basic checks/).waitFor();
  for (const fmt of ["md", "csv", "json"]) {
    await button("Save ." + fmt).click();
    await page.getByText("test." + fmt, { exact: true }).waitFor();
  }
  const reports = await page.evaluate(() => window.fixture.exports);
  assert.match(reports[0].content, /^# PowerLens/);
  assert.match(reports[1].content, /^field,value/);
  assert.equal(JSON.parse(reports[2].content).comparable, true);
  await button("Clear saved runs").click();
  await button("Cancel").click();
  await page.getByText("Run comparison").waitFor();
  await page.setViewportSize({ width: 320, height: 780 });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    320,
  );
  await button("Clear saved runs").click();
  await button("Delete summaries").click();
  assert.equal(await page.evaluate(() => localStorage.runs), "[]");

  await page.evaluate(() => (window.fixture.fail = "watch"));
  await button("Navigation").click();
  await button("Overview").click();
  await page.getByRole("alert").waitFor();
  await page.evaluate(() => (window.fixture.fail = ""));
  await button("Retry").click();
  await page.locator(".device").waitFor();
  await button("Navigation").click();
  await page.keyboard.press("Escape");
  assert.equal(
    await button("Navigation").getAttribute("aria-expanded"),
    "false",
  );
  const screens = [
    "Overview",
    "Issues",
    "Live monitoring",
    "Battery",
    "CPU & GPU",
    "Sleep analysis",
    "Applications",
    "Sensor Doctor",
    "Experiments",
    "History",
    "Settings",
  ];
  const widths = [320, 390, 720, 958, 1080, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 740 });
    for (const name of screens) {
      await nav(name);
      if (name === "History" || name === "Sleep analysis")
        await page.locator(".pager").waitFor();
      if (name === "Experiments") await page.locator(".conditions").waitFor();
      const overflow = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            "html,main,nav,section,summary,button,table",
          ),
        ]
          .filter((el) => el.scrollWidth > el.clientWidth + 2)
          .map((el) => [
            el.tagName,
            el.className,
            el.scrollWidth - el.clientWidth,
          ]),
      );
      assert.deepEqual(
        overflow,
        [],
        name + " at " + width + " px: " + JSON.stringify(overflow),
      );
      assert.equal(await page.locator("h1").count(), 1);
      assert.equal(await page.locator("nav [aria-current=page]").count(), 1);
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "Passed navigation, filtering, keyboard probes, retry, pagination, preferences, paired runs, report IPC and " +
      screens.length * widths.length +
      " layout checks.",
  );
} finally {
  await browser.close();
}
