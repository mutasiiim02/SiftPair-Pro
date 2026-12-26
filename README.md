# SiftPair Pro

A local-first systematic review workspace. Open the sample to try paired screening without a login. This is an independent beta with fictional training records. No affiliation with Rayyan.

## Start

Use GitHub Pages or run `python local_ai.py` and open http://127.0.0.1:8877 in a modern browser. No build or Python packages required. HTTPS or loopback is needed. Browser storage is specific to the device, browser and URL. Use a single editing tab.

1. The demo opens on a study. Check Duplicates and remove one copy. Use Screen to mark Include, Maybe or Exclude. Keyboard shortcuts 1, 2 and 3 work outside inputs. Supply reasons for exclusions.
2. Under Reviewers compare the simulated reviewer once all demo titles have decisions. Resolve conflicts. Open Full text for accepted titles, attach a local PDF or consult your own copy, then record eligibility. Extraction opens for accepted full texts. PICO sentence search uses keywords only.
3. Use Reports for selection counts, Export for CSV, included RIS, event log or JSON backup. Print the report to PDF using your browser. Counts are report-level and do not constitute a complete PRISMA diagram. Manually verify unique studies, reports sought and retrieval status.
4. For real work select Switch / new review → New review. Add a protocol and terms. Import UTF-8 files with + Import. Supports common RIS, PubMed NBIB, EndNote tagged, simple BibTeX and CSV with Title, Authors, Abstract, Year, Journal, PMID, DOI. Check counts and sample metadata before use. Advanced BibTeX macros, nonstandard tags and complex encodings are unsupported.
5. Resolve duplicates before screening. Normalized identifiers, title matches and a bounded similar-title heuristic suggest pairs for manual review. Use Reviewers → Blank round to share only citations and protocol, then freeze the library. Partner opens via Open file, uses a distinct reviewer name and returns Save my ballot. Compare after both reviewers finish. Adjudicate before beginning the next stage. Generate a separate blank round for full text. Agreement uses unweighted three-category Cohen’s kappa on paired votes before adjudication.
6. Relevance sorting uses keyword overlap then a local naive Bayes ranker after at least three positive and three negative screening votes. It changes ordering only. No stopping threshold or automatic exclusions.

## Optional model assistance

Install Ollama locally and download a model such as llama3.2. Run Ollama on loopback port 11434. Set SIFTPAIR_MODEL to override the model name. Start the Python server above and choose Local AI. The assistant sends criteria, title and abstract or manually pasted excerpt to that local service on request. Use a local model only. PICO quotes are checked for substring presence, not accuracy or context. Suggestions can be wrong. Review the source manually. The static GitHub Pages version cannot run the Python service.

## Boundaries

- IndexedDB saves locally. Keep separate PDF originals and frequent backups. Backups and ballots contain plain text, omit PDFs and are not authenticated. Open trusted files only. Never commit study files, protected health information or licensed PDFs. Clearing site data erases local reviews. Saved decisions and explicit saves persist; draft inputs can be lost when navigating.
- No account service, live sync, institutional controls, native app, automated PDF parsing or validated risk-of-bias tools. The bias fields are free text. No clinical or research validation. Pilot on known data first.
- The service worker caches the static app shell after first online load. Increment its cache version when releasing asset changes.

## Tests and contributions

Run `node test.cjs` with Node 22 or newer. Tests use synthetic references and a simulated DOM. To test on a device, repeat the demo steps and verify a backup restores as a new review. Contributions with reproducible fictional fixtures welcome.

MIT licensed.
