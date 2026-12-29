import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from "node:fs";

const site = JSON.parse(readFileSync("site.json", "utf8"));
const content = JSON.parse(readFileSync("content.json", "utf8"));

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const rich = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");

function check() {
  const raw = JSON.stringify(content) + JSON.stringify(site);
  const banned = [
    [/[\w.+-]+@[\w-]+\.[\w.]+/, "이메일"],
    [/01\d-?\d{3,4}-?\d{4}/, "전화번호"],
    [/\b20\d{7}\b/, "학번"],
    [/notion\.(so|com|site)/, "노션 주소"],
    [/sw-css/i, "비공개 저장소"],
    [/학점|평점|GPA|\d+점/i, "성적"],
  ];
  for (const [pattern, label] of banned) {
    const hit = raw.match(pattern);
    if (hit) throw new Error(`공개하면 안 되는 내용(${label}): ${hit[0]}`);
  }
  const names = new Set(content.projects.map((p) => p.name));
  for (const p of content.projects) {
    const extra = site.projects[p.name];
    if (!extra) throw new Error(`site.json에 없는 프로젝트: ${p.name}`);
    if (extra.image && !existsSync(`images/${extra.image}`)) throw new Error(`없는 그림: ${extra.image}`);
  }
  const ids = new Set();
  for (const r of content.records) {
    if (r.status !== "해결") throw new Error(`해결되지 않은 기록: ${r.title}`);
    if (!names.has(r.project)) throw new Error(`공개하지 않은 프로젝트의 기록: ${r.title}`);
    if (ids.has(r.id)) throw new Error(`같은 id: ${r.id}`);
    ids.add(r.id);
  }
}

const recordsOf = (name) =>
  content.records
    .filter((r) => r.project === name)
    .sort((a, b) => (a.importance === b.importance ? b.date.localeCompare(a.date) : a.importance === "높음" ? -1 : 1));

const AI = "AI 활용";
const usesAI = (r) => r.topics.includes(AI);

const link = (href, text) => `<a href="${esc(href)}">${esc(text)}</a>`;

function facts(p) {
  const rows = [
    ["기간", p.period],
    ["구성", p.team],
    ["맡은 일", p.role],
    ["기술", p.stack],
  ].filter(([, v]) => v);
  return `<dl class="facts">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
}

const links = (p) =>
  `<p class="links">${[p.run && link(p.run, "실행"), p.code && link(p.code, "코드")].filter(Boolean).join("")}</p>`;

function page({ title, description, root, body, path }) {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(site.url + path)}">
<link rel="icon" href="data:,">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="${root}style.css">
</head>
<body>
${body}
<footer><span>${link(site.github, "GitHub")}</span><span>${content.updated.replaceAll("-", ".")} 수정</span></footer>
</body>
</html>
`;
}

function home() {
  const projects = content.projects
    .map((p) => {
      const { slug } = site.projects[p.name];
      const cases = recordsOf(p.name)
        .map(
          (r) => `<li><a href="projects/${slug}/#${r.id}">${usesAI(r) ? `<em>${AI}</em>` : ""}<strong>${esc(r.title)}</strong><span>${esc(r.result)}</span></a></li>`,
        )
        .join("");
      return `<article class="project">
<div class="side"><h3><a href="projects/${slug}/">${esc(p.name)}</a></h3><p>${esc(p.period)}</p><p>${esc(p.team)}</p></div>
<div class="main"><p class="summary">${esc(p.summary)}</p>
${p.role ? `<p class="meta"><b>맡은 일</b>${esc(p.role)}</p>` : ""}
<p class="meta"><b>기술</b>${esc(p.stack)}</p>
${cases ? `<ul class="cases">${cases}</ul>` : ""}
${links(p)}</div>
</article>`;
    })
    .join("\n");
  const activities = content.activities
    .map((a) => `<li><span>${esc(a.when || "")}</span><span>${esc(a.kind)}</span><span>${esc(a.name)}${a.note ? ` <small>${esc(a.note)}</small>` : ""}</span></li>`)
    .join("");
  return page({
    title: `${site.name} 포트폴리오`,
    description: `${site.school} ${site.name}의 프로젝트와 문제 해결 기록`,
    root: "",
    path: "",
    body: `<header class="intro"><h1>${esc(site.name)}</h1><p>${esc(site.school)}</p><p>${link(site.github, "github.com/moonbomee")}</p></header>
<main>
<section><h2>프로젝트</h2>
${projects}
</section>
${activities ? `<section><h2>활동</h2><ul class="activities">${activities}</ul></section>` : ""}
</main>`,
  });
}

function detail(p) {
  const { slug, image, caption } = site.projects[p.name];
  const article = (r) => `<article class="record" id="${r.id}">
<h3>${esc(r.title)}</h3>
<p class="stamp">${r.date.replaceAll("-", ".")}<span>${r.topics.filter((t) => t !== AI).map(esc).join(", ")}</span></p>
<p class="result"><b>결과</b>${rich(r.result)}</p>
<dl>${r.body.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${rich(v)}</dd></div>`).join("")}
<div class="lesson"><dt>배운 점</dt><dd>${rich(r.lesson)}</dd></div></dl>
${r.link && r.link !== p.code ? `<p class="links">${link(r.link, r.link.includes("/pulls") ? "PR 목록" : "변경 내용")}</p>` : ""}
</article>`;
  const records = recordsOf(p.name);
  const section = (title, list) =>
    list.length ? `<section><h2>${title}</h2>\n${list.map(article).join("\n")}\n</section>` : "";
  return page({
    title: `${p.name} | ${site.name}`,
    description: p.summary,
    root: "../../",
    path: `projects/${slug}/`,
    body: `<nav><a href="../../">${esc(site.name)}</a></nav>
<main class="detail">
<h1>${esc(p.name)}</h1>
<p class="summary">${esc(p.summary)}</p>
${facts(p)}
${links(p)}
${image ? `<figure><a href="../../images/${image}"><img src="../../images/${image}" alt="${esc(caption)}"></a><figcaption>${esc(caption)}</figcaption></figure>` : ""}
${section(AI, records.filter(usesAI))}
${section("문제 해결", records.filter((r) => !usesAI(r)))}
</main>`,
  });
}

check();
rmSync("projects", { recursive: true, force: true });
writeFileSync("index.html", home());
for (const p of content.projects) {
  const dir = `projects/${site.projects[p.name].slug}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/index.html`, detail(p));
}
console.log(`프로젝트 ${content.projects.length}개, 기록 ${content.records.length}개, 활동 ${content.activities.length}개`);
