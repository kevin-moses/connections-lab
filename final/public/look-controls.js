// Controls for the look's settings (scene.js's PARAMS), shared by the lab's panel and the room's
// Tune panel: one collapsible section per group, rows hidden when their mode ignores them, and the
// color-cycle wheels. Also writes look.js. A classic script, like scene.js.
window.LookControls = (() => {
    const { PARAMS, DEFAULTS, CYCLES, cyclePosition } = window.Breathe;
    const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

    // Builds the controls into root. Each edit changes params in place, then calls onChange.
    // open: "all" opens every section the first time, "none" starts them closed; after that each
    // keeps whatever the person left it as. labOnly rows are left out unless lab is set.
    function render(root, params, { onChange = () => {}, open = "all", lab = false } = {}) {
        const opened = new Set([...root.querySelectorAll("details[open]")].map((d) => d.dataset.group));
        const firstTime = root.childElementCount === 0;
        root.replaceChildren();
        root.classList.add("look-controls");
        const rows = [];
        const refresh = () => { for (const { def, row } of rows) row.hidden = def.when ? !def.when(params) : false; };
        const changed = () => { refresh(); onChange(); };
        let section = null;
        for (const def of PARAMS) {
            if (def.labOnly && !lab) continue;
            if (!section || section.dataset.group !== def.group) {
                section = el("details", { open: firstTime ? open === "all" : opened.has(def.group) });
                section.dataset.group = def.group;
                section.append(el("summary", { textContent: def.group }));
                root.append(section);
            }
            const row = el("label", { className: `row ${def.kind}`, title: def.hint ?? "" });
            row.append(el("span", { textContent: def.label }), ...control(def, params, changed));
            rows.push({ def, row });
            section.append(row);
        }
        refresh();
    }

    function control(def, p, changed) {
        if (def.kind === "range") {
            const input = el("input", { type: "range", min: def.min, max: def.max, step: def.step, value: p[def.key] });
            const out = el("output");
            const show = () => { out.textContent = `${+Number(p[def.key]).toFixed(4)}${def.unit ? " " + def.unit : ""}`; };
            input.addEventListener("input", () => { p[def.key] = Number(input.value); show(); changed(); });
            show();
            return [input, out];
        }
        if (def.kind === "select") {
            const select = el("select");
            for (const o of def.options) select.append(el("option", { value: o, textContent: o }));
            select.value = p[def.key];
            select.addEventListener("change", () => { p[def.key] = select.value; changed(); });
            return [select];
        }
        if (def.kind === "wheel") {
            const wheel = el("div", { className: "cycle-wheel" });
            wheel.dataset.cycle = def.cycle;
            wheel.append(el("div", { className: "wheel-dot" }));
            return [wheel];
        }
        if (def.kind === "color") {
            const input = el("input", { type: "color", value: p[def.key] });
            const out = el("output", { textContent: p[def.key] });
            input.addEventListener("input", () => { p[def.key] = input.value; out.textContent = input.value; changed(); });
            return [input, out];
        }
        const box = el("input", { type: "checkbox", checked: p[def.key] });
        box.addEventListener("change", () => { p[def.key] = box.checked; changed(); });
        return [box];
    }

    // The cycle wheels in root: the five colors as a ring, holding then blending as the colors do,
    // with a dot that goes around once per cycle. Call every frame while they show.
    function updateWheels(root, p, t) {
        for (const wheel of root.querySelectorAll(".cycle-wheel")) {
            const cycle = CYCLES[wheel.dataset.cycle];
            if (!cycle.on(p)) continue;
            const k = cycle.keys.length, slice = 360 / k, hold = p[cycle.hold];
            const stops = cycle.keys.flatMap((key, j) => [`${p[key]} ${j * slice}deg`, `${p[key]} ${(j + hold) * slice}deg`]);
            const gradient = `conic-gradient(${stops.join(", ")}, ${p[cycle.keys[0]]} 360deg)`;
            if (gradient !== wheel.dataset.gradient) wheel.style.background = wheel.dataset.gradient = gradient;
            const { u } = cyclePosition(p, cycle, t);
            wheel.querySelector(".wheel-dot").style.transform = `rotate(${((u % k) / k) * 360}deg)`;
        }
    }

    // Every setting, colors included, even those still at their defaults, so a copy is the whole
    // look and survives later changes to the defaults.
    const allSettings = (p) => Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, p[k]]));
    const lookFile = (p) => `// The room's look: every setting scene.js reads, as chosen in the lab (lab.html).
// To change it, tune the lab, press "Copy for room" and paste over this whole file.
window.BREATHE_LOOK = ${JSON.stringify(allSettings(p), null, 4)};
`;
    // Reads copied settings or a whole look.js: everything from the first { to the last }.
    const parseSettings = (text) => JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));

    return { render, updateWheels, allSettings, lookFile, parseSettings };
})();
