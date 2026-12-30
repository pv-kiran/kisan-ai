// Fills the JavaScript heap.
const kept = [];
for (;;) kept.push(new Array(100_000).fill({ at: kept.length }));
