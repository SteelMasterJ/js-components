import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { mount } from "@vue/test-utils";
import JsTitleBar from "../src/components/TitleBar.vue";
import JsPanelNav from "../src/components/PanelNav.vue";

// ---- WCAG contrast helpers -------------------------------------------------
const channel = (v) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex) => {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};
const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const tokens = Object.fromEntries(
  [...readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8").matchAll(
    /--(js-color-[\w-]+):\s*(#[0-9a-fA-F]{6})\b/g,
  )].map((m) => [m[1], m[2]]),
);

describe("a11y guard: design-token contrast (WCAG 2 AA 4.5:1)", () => {
  const pairs = [
    ["js-color-text", "js-color-surface"],
    ["js-color-text", "js-color-surface-alt"],
    ["js-color-text", "js-color-surface-hover"],
    ["js-color-text-muted", "js-color-surface"],
    ["js-color-text-muted", "js-color-surface-alt"],
    ["js-color-text-inverse", "js-color-surface-dark"],
    ["js-color-text-inverse", "js-color-surface-dark-hover"],
    ["js-color-text-inverse-muted", "js-color-surface-dark"],
    ["js-color-primary-text", "js-color-primary"],
    ["js-color-primary-text", "js-color-primary-hover"],
    ["js-color-primary", "js-color-surface"],
    ["js-color-text-inverse", "js-color-success"],
    ["js-color-text-inverse", "js-color-danger"],
    ["js-color-text-inverse", "js-color-orange"],
    ["js-color-text-inverse", "js-color-purple"],
    ["js-color-warning-text", "js-color-warning"],
    ["js-color-info-text", "js-color-info-soft"],
    ["js-color-success-text", "js-color-success-soft"],
    ["js-color-danger-text", "js-color-danger-soft"],
    ["js-color-warning-text-strong", "js-color-warning-soft"],
    ["js-color-info-dark-text", "js-color-info-dark-bg"],
    ["js-color-success-dark-text", "js-color-success-dark-bg"],
    ["js-color-danger-dark-text", "js-color-danger-dark-bg"],
    ["js-color-warning-dark-text", "js-color-warning-dark-bg"],
    ["js-color-disabled-text", "js-color-disabled-bg"],
  ];
  it.each(pairs)("%s on %s", (fg, bg) => {
    expect(tokens[fg], `missing token ${fg}`).toBeTruthy();
    expect(tokens[bg], `missing token ${bg}`).toBeTruthy();
    expect(ratio(tokens[fg], tokens[bg])).toBeGreaterThanOrEqual(4.5);
  });
});

describe("a11y guard: light-on-light playground demos", () => {
  // `titleDark` means DARK TEXT on the (light) panel title bar, so a
  // `light-text` nav item placed in a panel header renders white-on-light.
  const walk = (dir) =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? walk(p) : [p];
    });
  it("never places theme=\"light-text\" items inside a JsPanel #subActions slot", () => {
    const offenders = walk(join(process.cwd(), "playground"))
      .filter((f) => f.endsWith(".vue"))
      .filter((f) => {
        const src = readFileSync(f, "utf8");
        const m = src.match(/<template #subActions>[\s\S]*?<\/template>/g) || [];
        return m.some((block) => block.includes('theme="light-text"'));
      });
    expect(offenders).toEqual([]);
  });
});

describe("a11y guard: unique landmarks", () => {
  it("TitleBar names its action landmarks after the title so several bars stay unique", () => {
    const mk = (title) =>
      mount(JsTitleBar, {
        props: {
          title,
          buttons: [{ label: "Go", button: "button" }],
        },
      });
    const a = mk("Alpha");
    const b = mk("Beta");
    const labels = [a, b].flatMap((w) =>
      w.findAll("nav").map((n) => n.attributes("aria-label")),
    );
    expect(labels.every(Boolean)).toBe(true);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("TitleBar honors an explicit actionsLabel", () => {
    const w = mount(JsTitleBar, {
      props: {
        title: "X",
        actionsLabel: "Custom actions",
        buttons: [{ label: "Go", button: "button" }],
      },
    });
    expect(w.find('nav[aria-label="Custom actions"]').exists()).toBe(true);
  });

  it("PanelNav search landmark has a unique accessible name", () => {
    const items = [1, 2, 3].map((n) => ({ label: `Item ${n}`, button: "button" }));
    const mk = (ariaLabel) =>
      mount(JsPanelNav, { props: { ariaLabel, items, search: true, searchMinCount: 1 } });
    const a = mk("First list");
    const b = mk("Second list");
    const la = a.find('[role="search"]').attributes("aria-label");
    const lb = b.find('[role="search"]').attributes("aria-label");
    expect(la).toBeTruthy();
    expect(lb).toBeTruthy();
    expect(la).not.toBe(lb);
  });
});
