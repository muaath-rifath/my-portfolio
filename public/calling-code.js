import "./phone.js";

const { getCountries, getCountryCallingCode, parsePhoneNumberFromString } = window.libphonenumber;
const names = new Intl.DisplayNames(["en"], { type: "region" });
const normalize = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const countries = getCountries().map(region => ({
  region, name: names.of(region), code: "+" + getCountryCallingCode(region),
  flag: String.fromCodePoint(...[...region].map(c => c.charCodeAt(0) + 127397)),
})).sort((a,b) => a.name.localeCompare(b.name, "en"));

export default function mount(signal) {
  const dialog = document.querySelector("#countries");
  const trigger = document.querySelector("#region");
  const phone = document.querySelector("#phone");
  const search = dialog.querySelector("input");
  const list = dialog.querySelector('[role="listbox"]');
  const empty = dialog.querySelector(".country-empty");
  let selected, active, matches;

  function select(country) {
    selected = country;
    trigger.querySelector("span").textContent = country.flag + " " + country.code;
    trigger.setAttribute("aria-label", "Country calling code, " + country.name + " " + country.code);
  }
  select(countries.find(c => c.region === "IN"));
  trigger.hidden = false;

  function highlight(index) {
    list.children[active]?.classList.remove("highlight");
    active = index;
    const row = list.children[index];
    if (!row) return search.removeAttribute("aria-activedescendant");
    row.classList.add("highlight");
    search.setAttribute("aria-activedescendant", row.id);
    row.scrollIntoView({ block: "nearest" });
  }
  function filter() {
    const term = normalize(search.value);
    const q = ({ uk: "united kingdom", usa: "united states", uae: "united arab emirates" })[term] ?? term;
    matches = countries.filter(c => normalize(c.name).includes(q) ||
      c.region.toLowerCase().startsWith(q) || c.code.startsWith(q.startsWith("+") ? q : "+" + q));
    list.replaceChildren(...matches.map(c => {
      const row = document.createElement("div");
      row.id = "country-" + c.region;
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", String(c === selected));
      const code = document.createElement("strong");
      code.textContent = c.code;
      row.append(c.flag + "  " + c.name, code);
      return row;
    }));
    empty.hidden = !!matches.length;
    list.scrollTop = 0;
    highlight(q ? 0 : matches.indexOf(selected));
  }
  function choose(index) {
    if (!matches[index]) return;
    select(matches[index]);
    dialog.close();
    phone.focus();
  }
  function fitKeyboard() {
    const viewport = window.visualViewport;
    dialog.style.setProperty("--available", (viewport?.height ?? innerHeight) + "px");
    dialog.style.setProperty("--keyboard", Math.max(0, innerHeight - (viewport?.height ?? innerHeight) - (viewport?.offsetTop ?? 0)) + "px");
  }
  trigger.onclick = () => {
    search.value = "";
    fitKeyboard();
    dialog.showModal();
    filter();
    search.focus();
  };
  window.visualViewport?.addEventListener("resize", fitKeyboard, { signal });
  dialog.querySelector("button").onclick = () => dialog.close();
  dialog.onclick = e => {
    if (e.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right ||
        e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
  };
  search.oninput = filter;
  search.onkeydown = e => {
    if (e.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      choose(active);
    } else if (["ArrowUp", "ArrowDown"].includes(e.key)) {
      e.preventDefault();
      highlight(Math.max(0, Math.min(matches.length - 1, active + (e.key === "ArrowDown" ? 1 : -1))));
    }
  };
  list.onclick = e => {
    const row = e.target.closest('[role="option"]');
    if (row) choose([...list.children].indexOf(row));
  };
  phone.oninput = () => {
    const value = phone.value.trim();
    if (!value.startsWith("+")) return;
    const parsed = parsePhoneNumberFromString(value);
    const country = countries.find(c => c.region === parsed?.country);
    if (country && parsed.isPossible()) {
      select(country);
      phone.value = parsed.nationalNumber;
    }
  };
  phone.form.addEventListener("formdata", ({formData}) => {
    const value = phone.value.trim();
    if (!value) return;
    const number = parsePhoneNumberFromString(value, selected.region);
    formData.set("phone", number?.number ?? (value.startsWith("+") ? value : selected.code + " " + value));
  }, { signal });
}
