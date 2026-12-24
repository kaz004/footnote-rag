# Footnote

Ask questions across your own documents. Every sentence of the answer links to the exact line it came from, and Footnote says so when the documents don't have the answer.

It runs entirely in the browser: no server, no account, no API key. Your files are never uploaded.

**Live:** https://kaz004.github.io/footnote-rag/

## What it does

- Opens PDF, Word, Markdown and text files, and keeps them in your browser (IndexedDB)
- Searches by words and by meaning, then merges the two rankings
- Answers by quoting, with numbered footnotes that open the source at the marked line
- Refuses when the evidence is too weak
- Has a built-in test, so you can measure the search instead of trusting it

## How it works

```
file -> blocks -> sentences -> passages (up to 90 words, never across a heading)
                                  |
question ---> BM25 (words) -------+---> reciprocal rank fusion -> top 6 passages
        \---> MiniLM vectors -----/              |
                                                 v
                      score every run of 1 to 3 neighbouring sentences
                                                 |
                    best run too weak? -> "Your documents don't answer this"
                    otherwise          -> quote the best lines, with footnotes
```

| File | Job |
| --- | --- |
| `js/core.js` | Splitting, BM25, fusion, evidence threshold. Pure functions, tested in Node |
| `js/search.js` | Indexing, search, answers |
| `js/worker.js` | Runs the search model in a Web Worker with Transformers.js |
| `js/parse.js` | PDF, Word and text readers |
| `js/app.js` | Interface |

## Results

"Test the search" in the app runs 44 questions against the sample documents. In Chromium on the development machine:

| Measure | Result |
| --- | --- |
| Final answer quotes the right line | 31 of 32 |
| Refuses when there is no answer | 12 of 12 |
| Right passage ranked first, words and meaning | 29 of 32 |
| Right passage ranked first, meaning only | 24 of 32 |
| Right passage ranked first, words only | 25 of 32 |

The evidence threshold was chosen on these same questions, and the sample documents are short. Expect lower numbers on long or messy files.

## Decisions

- **Quotes, not generated text.** I built a version where a small open-source language model (LFM2-350M, on WebGPU) wrote the answers. It said "Yes, you can cook rice in your room" when the document says the opposite, and a similarity check did not catch it. Quoted lines can't be wrong in that way, so the writer came out.
- **No reranker.** A cross-encoder (another 23 MB) picked the right single sentence only one or two more times per question set, so it wasn't worth the download.
- **Runs of sentences.** Answers are often split over two sentences, and neither matches well alone. Scoring short runs separated answerable from unanswerable questions cleanly. Single passages did not.

## Limits

- The search model is English only.
- Scanned PDFs have no text to read. There is no OCR.
- The first visit downloads about 24 MB. After that it comes from the browser cache.

## Run it

```
npm start     # http://localhost:4173
npm test
```

There are no packages to install and no build step. Libraries and the model load from jsDelivr and Hugging Face.

## Model

- [all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2), Apache 2.0

Code: MIT. The sample documents are invented.
