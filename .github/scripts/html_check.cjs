// Non-blocking HTML validation; do not print source content or diagnostic messages.
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

async function main() {
  const dir = process.env.HTML_VALIDATE_DIR;
  const { HtmlValidate } = require(path.join(dir, "node_modules", "html-validate"));
  const validator = new HtmlValidate({ root: true, extends: ["html-validate:standard"] });
  const files = execFileSync("git", ["ls-files", "-z"]).toString().split("\0")
    .filter(p => p.endsWith(".html") && !p.startsWith("vendor/") && !p.startsWith(".github/"));
  let total = 0;
  for (const file of files) {
    const report = await validator.validateString(fs.readFileSync(file, "utf8"), file);
    for (const result of report.results) {
      for (const m of result.messages) {
        const rule = /^[a-z0-9:/-]+$/i.test(m.ruleId || "") ? m.ruleId : "html";
        console.log("WARNING: HTML " + file + ":" + (Number(m.line) || 0) + " (" + rule + ")");
        total++;
      }
    }
  }
  console.log("HTML: " + files.length + " files checked, " + total + " warnings.");
}

main().catch(() => {
  console.log("WARNING: HTML validator could not complete.");
});
