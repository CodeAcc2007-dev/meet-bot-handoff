// Keep this dependency statically visible to the Vercel file tracer.
// PptxGenJS 4 ships an untyped .js ESM entry that some Node runtimes parse as CJS.
module.exports = require("pptxgenjs");
