// Stand-in for next/navigation outside Next (scripts/benchmark-shim.cjs).
const stop = (what) => () => { throw new Error(`${what} is not available outside Next`); };
module.exports = { notFound: stop('notFound'), redirect: stop('redirect'), permanentRedirect: stop('permanentRedirect') };
