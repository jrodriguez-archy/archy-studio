// scripts/benchmark.ts runs the app's renderer outside Next: next/navigation (pulled in by lib/brand.ts,
// never called here) cannot load under the react-server condition, so it gets a stand-in.
const Module = require('module');
const load = Module._load;
const stand = require('./benchmark-navigation.cjs');
Module._load = function (request, ...rest) {
  if (/^next\/navigation(\.js)?$/.test(request) || /[\\/]next[\\/]navigation\.js$/.test(request)) return stand;
  return load.call(this, request, ...rest);
};
